import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { pool } from './db/client.ts';
import { hashPassword } from './modules/auth/password.ts';
import { importLegacy } from './modules/domain/legacy-import.ts';
import { transaction } from './lib/transaction.ts';
const app = createApp();
const origin = 'http://localhost:5173';
const password = 'Audit passphrase 2027 only!';
type Session = { cookie: string; csrf: string; id: string };
let admin: Session;
let collector: Session;
let tempId: string;
function post(path: string, body: object, session?: Session) {
  let req = request(app).post(`/api${path}`).set('Origin', origin).set('X-Pump-Request', '1');
  if (session) req = req.set('Cookie', session.cookie).set('X-CSRF-Token', session.csrf);
  return req.send(body);
}
function patch(id: string, body: object, session = admin) {
  return request(app)
    .patch(`/api/users/${id}`)
    .set('Origin', origin)
    .set('X-Pump-Request', '1')
    .set('Cookie', session.cookie)
    .set('X-CSRF-Token', session.csrf)
    .send(body);
}
async function login(username: string, pwd = password): Promise<Session> {
  const res = await post('/auth/login', { username, password: pwd }).expect(200);
  return {
    cookie: (res.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!,
    csrf: res.body.data.csrfToken,
    id: res.body.data.user.id,
  };
}
describe.skipIf(process.env.RUN_DB_TESTS !== '1')(
  'PostgreSQL security and data integration',
  () => {
    beforeAll(async () => {
      const schema = await pool.query('SELECT current_schema() AS schema');
      if (!/^pump_audit_[a-f0-9]{16}$/.test(schema.rows[0].schema))
        throw new Error('Refusing to test outside isolated audit schema');
      const hash = await hashPassword(password);
      await pool.query(
        "INSERT INTO users(username,password_hash,role,permissions,must_change_password) VALUES('auditadmin',$1,'admin','{}',false),('auditcollector',$1,'collector',ARRAY['payment-collection'],false)",
        [hash],
      );
      admin = await login('auditadmin');
      collector = await login('auditcollector');
    });
    afterAll(async () => {
      await pool.end();
    });
    it('issues HttpOnly SameSite cookies and stores only hashed session tokens', async () => {
      const res = await post('/auth/login', { username: 'auditadmin', password }).expect(200);
      const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).not.toContain('Domain=');
      const raw = cookie.split(';')[0]!.split('=')[1]!;
      const stored = await pool.query('SELECT token_hash FROM sessions');
      expect(
        stored.rows.every((row) => /^[a-f0-9]{64}$/.test(row.token_hash) && row.token_hash !== raw),
      ).toBe(true);
      expect(res.body.data.user.password_hash).toBeUndefined();
    });
    it('returns identical failures for missing users and wrong passwords', async () => {
      const a = await post('/auth/login', { username: 'missinguser', password }).expect(401);
      const b = await post('/auth/login', { username: 'auditadmin', password: 'wrong' }).expect(
        401,
      );
      expect(a.body.error.message).toBe(b.body.error.message);
    });
    it('rejects unauthenticated access to every business resource and user administration', async () => {
      for (const path of [
        'data',
        'tanks',
        'fuel-rates',
        'nozzle-entries',
        'fuel-in-entries',
        'dip-tests',
        'opening-stocks',
        'payment-collections',
        'users',
        'users/audit',
      ])
        await request(app).get(`/api/${path}`).expect(401);
    });
    it('checks Origin, request header, JSON content type and CSRF token', async () => {
      await request(app).post('/api/tanks').send({}).expect(403);
      await request(app)
        .post('/api/tanks')
        .set('Origin', 'https://attacker.invalid')
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .send({})
        .expect(403);
      await request(app)
        .post('/api/tanks')
        .set('Origin', origin)
        .set('Cookie', admin.cookie)
        .send({})
        .expect(403);
      await request(app)
        .post('/api/tanks')
        .set('Origin', origin)
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .send({})
        .expect(403);
      await request(app)
        .post('/api/tanks')
        .set('Origin', origin)
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', 'a'.repeat(43))
        .send({})
        .expect(403);
      await request(app)
        .post('/api/tanks')
        .set('Origin', origin)
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .set('Content-Type', 'text/plain')
        .send('{}')
        .expect(415);
    });
    it('enforces page permissions on APIs and filters snapshots', async () => {
      const res = await request(app).get('/api/data').set('Cookie', collector.cookie).expect(200);
      expect(res.body.data.rates).toEqual([]);
      expect(res.body.data.nozzleEntries).toEqual([]);
      await request(app).get('/api/fuel-rates').set('Cookie', collector.cookie).expect(403);
      await request(app).get('/api/users').set('Cookie', collector.cookie).expect(403);
      await post('/nozzle-entries', {}, collector).expect(403);
      await post('/tanks', {}, collector).expect(403);
      await post('/users', {}, collector).expect(403);
    });
    it('creates accounts only as admin and forces temporary password changes', async () => {
      const res = await post(
        '/users',
        { username: 'temporary', password, role: 'collector', permissions: ['daily-entry'] },
        admin,
      ).expect(201);
      tempId = res.body.data.id;
      const temp = await login('temporary');
      await request(app).get('/api/data').set('Cookie', temp.cookie).expect(403);
      const changed = await post(
        '/auth/password',
        { currentPassword: password, newPassword: 'Changed audit password 2027!' },
        temp,
      ).expect(200);
      expect(changed.body.data.user.mustChangePassword).toBe(false);
      await request(app).get('/api/auth/me').set('Cookie', temp.cookie).expect(401);
      await post('/auth/login', { username: 'temporary', password }).expect(401);
      await login('temporary', 'Changed audit password 2027!');
      await post(
        '/users',
        { username: 'TEMPORARY', password, role: 'collector', permissions: [] },
        admin,
      ).expect(409);
      await post(
        '/users',
        { username: 'badpermission', password, role: 'collector', permissions: ['users'] },
        admin,
      ).expect(400);
    });
    it('revokes sessions when permissions change or accounts are disabled and prevents self-lockout', async () => {
      await patch(collector.id, {
        role: 'collector',
        permissions: ['daily-entry'],
        active: true,
      }).expect(200);
      await request(app).get('/api/data').set('Cookie', collector.cookie).expect(401);
      collector = await login('auditcollector');
      await request(app).get('/api/nozzle-entries').set('Cookie', collector.cookie).expect(200);
      await request(app)
        .get('/api/payment-collections')
        .set('Cookie', collector.cookie)
        .expect(403);
      await patch(tempId, { role: 'collector', permissions: [], active: false }).expect(200);
      await post('/auth/login', {
        username: 'temporary',
        password: 'Changed audit password 2027!',
      }).expect(401);
      await patch(admin.id, { role: 'collector', permissions: [], active: true }).expect(400);
    });
    it('rejects expired and idle sessions and logout revokes the token', async () => {
      const s = await login('auditadmin');
      await pool.query(
        "UPDATE sessions SET expires_at=now()-interval '1 minute' WHERE user_id=$1 AND token_hash=(SELECT token_hash FROM sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1)",
        [s.id],
      );
      await request(app).get('/api/auth/me').set('Cookie', s.cookie).expect(401);
      const idle = await login('auditadmin');
      await pool.query(
        "UPDATE sessions SET last_seen_at=now()-interval '31 minutes' WHERE user_id=$1",
        [idle.id],
      );
      await request(app).get('/api/auth/me').set('Cookie', idle.cookie).expect(401);
      admin = await login('auditadmin');
      const out = await login('auditcollector');
      await post('/auth/logout', {}, out).expect(204);
      await request(app).get('/api/auth/me').set('Cookie', out.cookie).expect(401);
    });
    let tankId: string;
    it('rolls back an invalid browser import and denies collectors access to import', async () => {
      const body = {
        tanks: [
          {
            name: 'Legacy tank',
            fuel: 'Diesel',
            diameterCm: 200,
            lengthCm: 600,
            nozzles: ['L1'],
            machines: ['LM1'],
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        rates: [],
        nozzleEntries: [
          {
            shiftDate: '2999-01-01',
            nozzle: 'L1',
            tank: 'Legacy tank',
            fuel: 'Diesel',
            currentReading: 20,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        fuelInEntries: [],
        dipTests: [],
        openingStocks: [],
        collections: [],
      };
      await post('/import-browser', body, admin).expect(400);
      expect((await pool.query('SELECT count(*)::int AS count FROM tanks')).rows[0].count).toBe(0);
      const fresh = await login('auditcollector');
      await post('/import-browser', body, fresh).expect(403);
    });
    it('imports complete browser records atomically, preserving timestamps and historical dip dimensions', async () => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const body = {
        tanks: [
          {
            name: 'Legacy tank',
            fuel: 'Diesel',
            diameterCm: 200,
            lengthCm: 600,
            nozzles: ['L1'],
            machines: ['LM1'],
            createdAt,
          },
        ],
        rates: [{ fuelName: 'Diesel', shiftDate: '2026-01-01', ratePerLiter: 90, createdAt }],
        nozzleEntries: [
          {
            shiftDate: '2026-01-01',
            nozzle: 'L1',
            tank: 'Legacy tank',
            fuel: 'Diesel',
            currentReading: 20,
            previousReading: 0,
            saleQty: 20,
            createdAt,
          },
        ],
        fuelInEntries: [],
        dipTests: [
          {
            shiftDate: '2026-01-01',
            tank: 'Legacy tank',
            fuel: 'Diesel',
            diameterCm: 180,
            lengthCm: 500,
            dipCm: 90,
            createdAt,
          },
        ],
        openingStocks: [],
        collections: [
          {
            shiftDate: '2026-01-01',
            machine: 'LM1',
            nozzles: [{ nozzle: 'L1', tank: 'Legacy tank', fuel: 'Diesel' }],
            method: 'Cash',
            amount: 100,
            createdAt,
          },
        ],
      };
      await expect(
        transaction(async (client) => {
          const result = await importLegacy(client, body, {
            id: admin.id,
            username: 'auditadmin',
            role: 'admin',
            permissions: [],
            mustChangePassword: false,
          });
          expect(result.count).toBe(5);
          const dip = (await client.query('SELECT * FROM dip_tests')).rows[0];
          expect(Number(dip.diameter_cm)).toBe(180);
          expect(Number(dip.length_cm)).toBe(500);
          const receipt = (await client.query('SELECT * FROM payment_collections')).rows[0];
          expect(receipt.created_at.toISOString()).toBe(createdAt);
          expect(Number(receipt.amount)).toBe(100);
          throw new Error('ROLLBACK_TEST_FIXTURE');
        }),
      ).rejects.toThrow('ROLLBACK_TEST_FIXTURE');
      expect((await pool.query('SELECT count(*)::int AS count FROM tanks')).rows[0].count).toBe(0);
    });
    it('stores canonical tank, nozzle and fuel mappings with database uniqueness', async () => {
      const res = await post(
        '/tanks',
        {
          name: 'Diesel tank',
          fuel: 'Diesel',
          diameterCm: 200,
          lengthCm: 600,
          nozzles: ['N1', 'N2'],
          machines: ['M1', 'M1'],
        },
        admin,
      ).expect(201);
      tankId = res.body.data.id;
      await post(
        '/tanks',
        {
          name: 'Petrol tank',
          fuel: 'Petrol',
          diameterCm: 200,
          lengthCm: 600,
          nozzles: ['N3', 'N4'],
          machines: ['M1', 'M1'],
        },
        admin,
      ).expect(201);
      await post(
        '/tanks',
        {
          name: 'Collision',
          fuel: 'Diesel',
          diameterCm: 200,
          lengthCm: 600,
          nozzles: ['n1'],
          machines: ['M2'],
        },
        admin,
      ).expect(409);
      const data = await request(app).get('/api/data').set('Cookie', admin.cookie).expect(200);
      expect(data.body.data.tanks).toHaveLength(2);
      expect(data.body.data.tanks[0].capacityLiters).toBeGreaterThan(18000);
      await post(
        '/import-browser',
        {
          tanks: [],
          rates: [],
          nozzleEntries: [],
          fuelInEntries: [],
          dipTests: [],
          openingStocks: [],
          collections: [],
        },
        admin,
      ).expect(409);
    });
    it('calculates nozzle sales and repairs the following reading after backdated edits', async () => {
      const reading = (date: string, value: number) =>
        post(
          '/nozzle-entries',
          { shiftDate: date, tank: 'forged', fuel: 'forged', nozzle: 'N1', currentReading: value },
          admin,
        );
      await reading('2026-01-01', 100).expect(201);
      await reading('2026-01-03', 300).expect(201);
      await reading('2026-01-02', 200).expect(201);
      await reading('2026-01-02', 220).expect(201);
      await reading('2026-01-02', 400).expect(400);
      await reading('2999-01-01', 500).expect(400);
      await reading('2026-99-99', 500).expect(400);
      const res = await request(app)
        .get('/api/nozzle-entries')
        .set('Cookie', admin.cookie)
        .expect(200);
      const next = res.body.data.find((r: { shiftDate: string }) => r.shiftDate === '2026-01-03');
      expect(next).toMatchObject({
        previousReading: 220,
        currentReading: 300,
        saleQty: 80,
        machine: 'M1',
        tank: 'Diesel tank',
        fuel: 'Diesel',
      });
    });
    it('validates fuel-in, opening capacity, and calculates dips using server tank dimensions', async () => {
      await post(
        '/fuel-in-entries',
        {
          shiftDate: '2026-01-03',
          tank: 'forged',
          fuel: 'forged',
          nozzle: 'N1',
          qty: 5,
          purpose: 'Testing',
        },
        admin,
      ).expect(201);
      await post(
        '/fuel-in-entries',
        {
          shiftDate: '2026-01-03',
          tank: 'Diesel tank',
          fuel: 'Diesel',
          qty: 10,
          purpose: 'Purchase',
        },
        admin,
      ).expect(400);
      await post(
        '/opening-stocks',
        { shiftDate: '2026-01-01', tank: 'Diesel tank', fuel: 'forged', qty: 999999 },
        admin,
      ).expect(400);
      await post(
        '/opening-stocks',
        { shiftDate: '2026-01-01', tank: 'Diesel tank', fuel: 'forged', qty: 1000 },
        admin,
      ).expect(201);
      await post(
        '/dip-tests',
        {
          shiftDate: '2026-01-03',
          tank: 'Diesel tank',
          fuel: 'forged',
          diameterCm: 999,
          lengthCm: 999,
          dipCm: 100,
        },
        admin,
      ).expect(201);
      const res = await request(app).get('/api/dip-tests').set('Cookie', admin.cookie).expect(200);
      expect(res.body.data[0]).toMatchObject({ diameterCm: 200, lengthCm: 600, fuel: 'Diesel' });
      expect(res.body.data[0].dipLiters).toBeCloseTo(res.body.data[0].capacityLiters / 2, 2);
    });
    it('records a mixed-fuel collection once, rejects invalid mappings and cannot delete receipts', async () => {
      const body = {
        shiftDate: '2026-01-03',
        machine: 'M1',
        nozzles: [{ nozzle: 'N1', fuel: 'forged' }, { nozzle: 'N3' }],
        method: 'Cash',
        amount: 500,
        salesperson: 'Collector',
        reference: 'hour one',
        idempotencyKey: randomUUID(),
      };
      const res = await post('/payment-collections', body, admin).expect(201);
      const again = await post('/payment-collections', body, admin).expect(201);
      expect(again.body.data.id).toBe(res.body.data.id);
      await post('/payment-collections', { ...body, amount: 501 }, admin).expect(409);
      await post(
        '/payment-collections',
        { ...body, machine: 'M2', idempotencyKey: randomUUID() },
        admin,
      ).expect(400);
      await post(
        '/payment-collections',
        { ...body, amount: -1, idempotencyKey: randomUUID() },
        admin,
      ).expect(400);
      const list = await request(app)
        .get('/api/payment-collections')
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].amount).toBe(500);
      expect(list.body.data[0].nozzles.map((n: { fuel: string }) => n.fuel)).toEqual([
        'Diesel',
        'Petrol',
      ]);
      await request(app)
        .delete(`/api/payment-collections/${res.body.data.id}`)
        .set('Origin', origin)
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrf)
        .expect(405);
    });
    it('preserves historical machine snapshots after configuration changes and protects used tanks', async () => {
      await request(app)
        .patch(`/api/tanks/${tankId}`)
        .set('Origin', origin)
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrf)
        .send({
          name: 'Diesel tank',
          fuel: 'Diesel',
          diameterCm: 200,
          lengthCm: 600,
          nozzles: ['N1', 'N2'],
          machines: ['M2', 'M2'],
        })
        .expect(200);
      const rows = await request(app)
        .get('/api/nozzle-entries')
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(rows.body.data[0].machine).toBe('M1');
      await request(app)
        .delete(`/api/tanks/${tankId}`)
        .set('Origin', origin)
        .set('X-Pump-Request', '1')
        .set('Cookie', admin.cookie)
        .set('X-CSRF-Token', admin.csrf)
        .expect(409);
    });
    it('rejects invalid data at the database layer and records an audit trail without secrets', async () => {
      await expect(
        pool.query(
          "INSERT INTO payment_collections(shift_date,machine,method,amount,idempotency_key,request_hash,recorded_by) VALUES('2026-01-01','M1','Cash',-1,$1,'hash',$2)",
          [randomUUID(), admin.id],
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        pool.query(
          "INSERT INTO fuel_in_entries(shift_date,tank,fuel,qty,purpose) VALUES('2026-01-01','tank','fuel',1,'Purchase')",
        ),
      ).rejects.toMatchObject({ code: '23514' });
      const res = await request(app)
        .get('/api/users/audit')
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(res.body.data.some((e: { action: string }) => e.action === 'user_updated')).toBe(true);
      expect(JSON.stringify(res.body)).not.toContain(password);
      expect(JSON.stringify(res.body)).not.toContain('scrypt$');
    });
    it('limits repeated login attempts before password verification', async () => {
      for (let n = 0; n < 10; n++)
        await post('/auth/login', { username: 'ratelimituser', password: 'invalid' }).expect(401);
      await post('/auth/login', { username: 'ratelimituser', password: 'invalid' }).expect(429);
    });
  },
);

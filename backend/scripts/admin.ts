import { emitKeypressEvents, createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { pool } from '../src/db/client.ts';
import { createUserSchema } from '../src/modules/auth/auth.schemas.ts';
import { hashPassword } from '../src/modules/auth/password.ts';
import { audit, transaction } from '../src/lib/transaction.ts';
async function secretPrompt(): Promise<string> {
  if (!stdin.isTTY) throw new Error('Use an interactive terminal for the password prompt.');
  stdout.write('Password (15–128 characters): ');
  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  return await new Promise((resolve, reject) => {
    let text = '';
    const handler = (value: string, key: { name?: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === 'c') {
        finish();
        reject(new Error('Cancelled.'));
      } else if (key.name === 'return') {
        finish();
        resolve(text);
      } else if (key.name === 'backspace') {
        if (text.length) {
          text = text.slice(0, -1);
          stdout.write('\b \b');
        }
      } else if (value && !key.ctrl && text.length < 128 && ![...value].some(character => {const code=character.codePointAt(0)!;return code<32||code===127;})) {
        text += value;
        stdout.write('*');
      }
    };
    function finish() {
      stdin.off('keypress', handler);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    }
    stdin.on('keypress', handler);
  });
}
try {
  const rl = createInterface({ input: stdin, output: stdout });
  const username = await new Promise<string>((resolve) =>
    rl.question('Administrator username: ', resolve),
  );
  rl.close();
  const password = await secretPrompt();
  const input = createUserSchema.parse({ username, password, role: 'admin', permissions: [] });
  const hash = await hashPassword(input.password);
  const reset = process.argv.includes('--reset');
  await transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(736027,1)');
    let result;
    if (reset) {
      result = await client.query(
        "UPDATE users SET password_hash=$1,active=true,must_change_password=false,updated_at=now() WHERE lower(username)=$2 AND role='admin' RETURNING id",
        [hash, input.username],
      );
      if (!result.rows[0]) throw new Error('Administrator not found.');
      await client.query('DELETE FROM sessions WHERE user_id=$1', [result.rows[0].id]);
    } else {
      if ((await client.query("SELECT 1 FROM users WHERE role='admin' AND active=true")).rowCount)
        throw new Error(
          'An administrator already exists. Create more accounts through Users & Access, or use --reset for offline recovery.',
        );
      result = await client.query(
        "INSERT INTO users(username,password_hash,role,permissions,must_change_password) VALUES($1,$2,'admin','{}',false) RETURNING id",
        [input.username, hash],
      );
    }
    await audit(
      client,
      result.rows[0].id,
      reset ? 'admin_recovered' : 'admin_bootstrapped',
      'user',
      result.rows[0].id,
    );
  });
  console.log(
    reset
      ? 'Administrator password recovered; previous sessions revoked.'
      : 'Administrator created. Sign in with the credentials you entered.',
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Administrator setup failed.');
  process.exitCode = 1;
} finally {
  await pool.end();
}

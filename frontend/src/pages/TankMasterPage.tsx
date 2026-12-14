import { useAuth } from '../features/auth/AuthProvider';
import { useState } from 'react';
import { TankForm } from '../features/tanks/components/TankForm';
import { TankTable } from '../features/tanks/components/TankTable';
import { formatNumber } from '../features/tanks/tank-math';
import type { TankDraft, TankRecord } from '../features/tanks/types';
import { useTankMaster } from '../features/tanks/use-tank-master';

export function TankMasterPage() {
  const { user } = useAuth();
  const { tanks, addTank, updateTank, removeTank } = useTankMaster();
  const [editingId, setEditingId] = useState<string | null>(null);

  const editingTank = tanks.find((tank) => tank.id === editingId) ?? null;
  const totalCapacity = tanks.reduce((total, tank) => total + tank.capacityLiters, 0);
  const fuelTypeCount = new Set(tanks.map((tank) => tank.fuel.toLowerCase())).size;
  const nozzleCount = tanks.reduce((total, tank) => total + tank.nozzles.length, 0);

  async function handleSave(draft: TankDraft) {
    if (editingTank) {
      await updateTank(editingTank.id, draft);
    } else {
      await addTank(draft);
    }

    setEditingId(null);
  }

  function handleEdit(tank: TankRecord) {
    setEditingId(tank.id);
    document.getElementById('tank-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleCancelEdit() {
    setEditingId(null);
  }

  async function handleDelete(id: string) {
    await removeTank(id);
    setEditingId(null);
  }

  return (
    <div className="page tank-master-page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Master data</p>
          <h1>Tank Master</h1>
          <p className="lede">
            Map every tank to one fuel type, with as many nozzles and machines as it has. Radius and
            geometric capacity are calculated from the tank dimensions in centimetres.
          </p>
        </div>

        <div className="master-summary">
          <div>
            <span>Tanks</span>
            <strong>{tanks.length}</strong>
          </div>
          <div>
            <span>Fuel types</span>
            <strong>{fuelTypeCount}</strong>
          </div>
          <div>
            <span>Nozzles</span>
            <strong>{nozzleCount}</strong>
          </div>
          <div>
            <span>Total capacity</span>
            <strong>
              {formatNumber(totalCapacity, 0)} <small>L</small>
            </strong>
          </div>
        </div>
      </header>

      {user?.role === 'admin' && (
        <TankForm
          key={editingTank?.id ?? 'new'}
          tanks={tanks}
          editingTank={editingTank}
          onSave={handleSave}
          onCancelEdit={handleCancelEdit}
          onDelete={handleDelete}
        />
      )}

      <section className="panel records-panel" aria-labelledby="records-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Added records</p>
            <h2 id="records-heading">
              Tanks <span className="count-badge">{tanks.length}</span>
            </h2>
            <p className="muted">
              {tanks.length === 0
                ? 'No tanks added yet.'
                : `${formatNumber(totalCapacity)} L total capacity across ${fuelTypeCount} fuel ${
                    fuelTypeCount === 1 ? 'type' : 'types'
                  } and ${nozzleCount} ${nozzleCount === 1 ? 'nozzle' : 'nozzles'}.`}
            </p>
          </div>
        </div>

        <TankTable
          tanks={tanks}
          editingId={editingId}
          onEdit={user?.role === 'admin' ? handleEdit : undefined}
        />

        <p className="storage-note">Changes are saved securely in the shared database.</p>
      </section>
    </div>
  );
}

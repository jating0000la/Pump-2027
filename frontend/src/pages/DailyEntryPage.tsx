import { useData } from '../features/data/DataProvider';
import { useAuth } from '../features/auth/AuthProvider';
import { useMemo, useState } from 'react';
import { DipTestForm } from '../features/daily-entry/components/DipTestForm';
import { DipTestTable } from '../features/daily-entry/components/DipTestTable';
import { FuelInForm } from '../features/daily-entry/components/FuelInForm';
import { FuelInTable } from '../features/daily-entry/components/FuelInTable';
import { NozzleEntryForm } from '../features/daily-entry/components/NozzleEntryForm';
import { NozzleEntryTable } from '../features/daily-entry/components/NozzleEntryTable';
import { OpeningStockForm } from '../features/daily-entry/components/OpeningStockForm';
import { OpeningStockTable } from '../features/daily-entry/components/OpeningStockTable';
import { loadDailyEntryOptions } from '../features/daily-entry/daily-entry-options';
import {
  formatQty,
  formatShiftDate,
  todayIsoDate,
} from '../features/daily-entry/daily-entry-utils';
import { useDailyEntry } from '../features/daily-entry/use-daily-entry';
import type {
  DipTestEntry,
  FuelInEntry,
  NozzleEntry,
  OpeningStockEntry,
} from '../features/daily-entry/types';

type DailyEntryTab = 'nozzle' | 'fuel-in' | 'dip' | 'opening-stock';

export function DailyEntryPage() {
  const {
    nozzleEntries,
    fuelInEntries,
    dipTests,
    openingStocks,
    saveNozzleEntry,
    removeNozzleEntry,
    addFuelInEntry,
    removeFuelInEntry,
    addDipTest,
    removeDipTest,
    saveOpeningStock,
    removeOpeningStock,
  } = useDailyEntry();
  const { tanks } = useData();
  const { user } = useAuth();
  const [deleteError, setDeleteError] = useState('');
  const options = useMemo(() => loadDailyEntryOptions(tanks), [tanks]);
  const [tab, setTab] = useState<DailyEntryTab>('nozzle');

  const today = todayIsoDate();
  const todayTotals = useMemo(() => {
    const sales = nozzleEntries
      .filter((entry) => entry.shiftDate === today)
      .reduce((total, entry) => total + entry.saleQty, 0);
    const purchases = fuelInEntries
      .filter((entry) => entry.shiftDate === today && entry.purpose === 'Purchase')
      .reduce((total, entry) => total + entry.qty, 0);
    const testing = fuelInEntries
      .filter((entry) => entry.shiftDate === today && entry.purpose === 'Testing')
      .reduce((total, entry) => total + entry.qty, 0);
    const dips = dipTests.filter((entry) => entry.shiftDate === today).length;
    const opening = openingStocks
      .filter((entry) => entry.shiftDate === today)
      .reduce((total, entry) => total + entry.qty, 0);

    return { sales, purchases, testing, dips, opening };
  }, [today, nozzleEntries, fuelInEntries, dipTests, openingStocks]);

  async function handleDeleteNozzleEntry(entry: NozzleEntry) {
    const label = `${entry.nozzle} reading for ${formatShiftDate(entry.shiftDate)}`;

    if (window.confirm(`Delete ${label}?`)) {
      try {
        await removeNozzleEntry(entry.id);
        setDeleteError('');
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : 'Delete failed.');
      }
    }
  }

  async function handleDeleteFuelInEntry(entry: FuelInEntry) {
    const label = `${entry.purpose} entry for ${formatShiftDate(entry.shiftDate)}`;

    if (window.confirm(`Delete ${label}?`)) {
      try {
        await removeFuelInEntry(entry.id);
        setDeleteError('');
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : 'Delete failed.');
      }
    }
  }

  async function handleDeleteDipTest(entry: DipTestEntry) {
    const label = `${entry.tank} dip test for ${formatShiftDate(entry.shiftDate)}`;

    if (window.confirm(`Delete ${label}?`)) {
      try {
        await removeDipTest(entry.id);
        setDeleteError('');
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : 'Delete failed.');
      }
    }
  }

  async function handleDeleteOpeningStock(entry: OpeningStockEntry) {
    const label = `${entry.tank} opening stock for ${formatShiftDate(entry.shiftDate)}`;

    if (window.confirm(`Delete ${label}?`)) {
      try {
        await removeOpeningStock(entry.id);
        setDeleteError('');
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : 'Delete failed.');
      }
    }
  }

  return (
    <div className="page daily-entry-page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Daily operations</p>
          <h1>Daily Entry</h1>
          <p className="lede">
            Record opening stock, nozzle readings, fuel-in movements, and tank dips for the shift.
            Sale quantity is the difference between the current and previous reading; purchases and
            testing are logged as added quantity.
          </p>
        </div>

        <div className="master-summary">
          <div>
            <span>Opening today</span>
            <strong>
              {formatQty(todayTotals.opening)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Sales today</span>
            <strong>
              {formatQty(todayTotals.sales)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Purchased today</span>
            <strong>
              {formatQty(todayTotals.purchases)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Testing today</span>
            <strong>
              {formatQty(todayTotals.testing)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Dips today</span>
            <strong>{todayTotals.dips}</strong>
          </div>
        </div>
      </header>

      {deleteError && <p role="alert">{deleteError}</p>}
      <div className="entry-tabs" role="tablist" aria-label="Daily entry sections">
        <button
          id="daily-entry-tab-nozzle"
          className={`entry-tab${tab === 'nozzle' ? ' is-active' : ''}`}
          type="button"
          role="tab"
          aria-selected={tab === 'nozzle'}
          aria-controls="daily-entry-panel-nozzle"
          onClick={() => setTab('nozzle')}
        >
          Nozzle Entry <span className="count-badge">{nozzleEntries.length}</span>
        </button>
        <button
          id="daily-entry-tab-fuel-in"
          className={`entry-tab${tab === 'fuel-in' ? ' is-active' : ''}`}
          type="button"
          role="tab"
          aria-selected={tab === 'fuel-in'}
          aria-controls="daily-entry-panel-fuel-in"
          onClick={() => setTab('fuel-in')}
        >
          Fuel In <span className="count-badge">{fuelInEntries.length}</span>
        </button>
        <button
          id="daily-entry-tab-dip"
          className={`entry-tab${tab === 'dip' ? ' is-active' : ''}`}
          type="button"
          role="tab"
          aria-selected={tab === 'dip'}
          aria-controls="daily-entry-panel-dip"
          onClick={() => setTab('dip')}
        >
          DIP Test <span className="count-badge">{dipTests.length}</span>
        </button>
        <button
          id="daily-entry-tab-opening-stock"
          className={`entry-tab${tab === 'opening-stock' ? ' is-active' : ''}`}
          type="button"
          role="tab"
          aria-selected={tab === 'opening-stock'}
          aria-controls="daily-entry-panel-opening-stock"
          onClick={() => setTab('opening-stock')}
        >
          Opening Stock <span className="count-badge">{openingStocks.length}</span>
        </button>
      </div>

      <div
        className="tab-panel"
        id="daily-entry-panel-nozzle"
        role="tabpanel"
        aria-labelledby="daily-entry-tab-nozzle"
        hidden={tab !== 'nozzle'}
      >
        <NozzleEntryForm
          nozzleOptions={options.nozzles}
          entries={nozzleEntries}
          onSave={saveNozzleEntry}
        />

        <section className="panel records-panel" aria-labelledby="nozzle-records-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Reading log</p>
              <h2 id="nozzle-records-heading">
                Nozzle readings <span className="count-badge">{nozzleEntries.length}</span>
              </h2>
              <p className="muted">
                Current − previous = sale qty. One reading per nozzle per shift date; saving the
                same pair updates it.
              </p>
            </div>
          </div>

          <NozzleEntryTable
            entries={nozzleEntries}
            onDelete={user?.role === 'admin' ? handleDeleteNozzleEntry : undefined}
          />

          <p className="storage-note">Records are saved in the shared database.</p>
        </section>
      </div>

      <div
        className="tab-panel"
        id="daily-entry-panel-fuel-in"
        role="tabpanel"
        aria-labelledby="daily-entry-tab-fuel-in"
        hidden={tab !== 'fuel-in'}
      >
        <FuelInForm
          tankOptions={options.tanks}
          nozzleOptions={options.nozzles}
          onSave={addFuelInEntry}
        />

        <section className="panel records-panel" aria-labelledby="fuel-in-records-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Stock log</p>
              <h2 id="fuel-in-records-heading">
                Fuel in log <span className="count-badge">{fuelInEntries.length}</span>
              </h2>
              <p className="muted">
                Purchases add stock to a tank; testing records a measured draw from a nozzle. Newest
                first.
              </p>
            </div>
          </div>

          <FuelInTable
            entries={fuelInEntries}
            onDelete={user?.role === 'admin' ? handleDeleteFuelInEntry : undefined}
          />

          <p className="storage-note">
            Fuel-in entries are saved in the shared database and kept as an append-only log.
          </p>
        </section>
      </div>

      <div
        className="tab-panel"
        id="daily-entry-panel-dip"
        role="tabpanel"
        aria-labelledby="daily-entry-tab-dip"
        hidden={tab !== 'dip'}
      >
        <DipTestForm tankOptions={options.tanks} onSave={addDipTest} />

        <section className="panel records-panel" aria-labelledby="dip-records-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Dip log</p>
              <h2 id="dip-records-heading">
                DIP test log <span className="count-badge">{dipTests.length}</span>
              </h2>
              <p className="muted">
                Each saved dip keeps the tank size used at the time, so historical litre conversions
                stay stable when a tank is edited. Newest first.
              </p>
            </div>
          </div>

          <DipTestTable
            entries={dipTests}
            onDelete={user?.role === 'admin' ? handleDeleteDipTest : undefined}
          />

          <p className="storage-note">
            Dip tests are saved in the shared database and kept as a measurement log.
          </p>
        </section>
      </div>

      <div
        className="tab-panel"
        id="daily-entry-panel-opening-stock"
        role="tabpanel"
        aria-labelledby="daily-entry-tab-opening-stock"
        hidden={tab !== 'opening-stock'}
      >
        <OpeningStockForm
          tankOptions={options.tanks}
          entries={openingStocks}
          onSave={saveOpeningStock}
        />

        <section className="panel records-panel" aria-labelledby="opening-stock-records-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Stock log</p>
              <h2 id="opening-stock-records-heading">
                Opening stock log <span className="count-badge">{openingStocks.length}</span>
              </h2>
              <p className="muted">
                Each tank's earliest entry sets its starting balance. Stock Report calculates later
                opening stock automatically from the previous day's closing stock.
              </p>
            </div>
          </div>

          <OpeningStockTable
            entries={openingStocks}
            onDelete={user?.role === 'admin' ? handleDeleteOpeningStock : undefined}
          />

          <p className="storage-note">
            Opening stock is saved in the shared database and kept as a daily stock log.
          </p>
        </section>
      </div>
    </div>
  );
}

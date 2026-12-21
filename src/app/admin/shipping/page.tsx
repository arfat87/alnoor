'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { formatInr } from '@/components/admin/admin-utils';
import type { CourierName, PincodeRuleRow, PincodeZone } from '@/types/domain';

export default function AdminShippingPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [shiprocketMode, setShiprocketMode] = useState<'sandbox' | 'live'>('sandbox');
  const [pincodeRules, setPincodeRules] = useState<PincodeRuleRow[]>([]);
  const [pincodeSearch, setPincodeSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPincode, setSavingPincode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Pincode form
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [zone, setZone] = useState<PincodeZone>('Metro');
  const [isServiceable, setIsServiceable] = useState(true);
  const [codAvailable, setCodAvailable] = useState(true);
  const [etaMin, setEtaMin] = useState(3);
  const [etaMax, setEtaMax] = useState(5);
  const [extraFee, setExtraFee] = useState(0);
  const [preferredCourier, setPreferredCourier] = useState<CourierName>('Delhivery');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/shipping', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load shipping config');
        return;
      }
      setSettings(data.settings || {});
      setShiprocketMode(data.shiprocketMode || 'sandbox');
      setPincodeRules(data.pincodeRules || []);
    } catch {
      setError('Network error loading shipping');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveShippingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/shipping', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save shipping config');
        return;
      }
      setSettings(data.settings);
      setShiprocketMode(data.shiprocketMode);
      setFeedback('Shipping zones, COD cap, and Shiprocket settings saved.');
    } catch {
      setError('Network error saving shipping settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPincode(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/shipping/pincodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pincode: pincode.trim(),
          city: city.trim(),
          state: stateName.trim(),
          zone,
          isServiceable,
          codAvailable,
          etaDaysMin: Number(etaMin),
          etaDaysMax: Number(etaMax),
          extraShippingFee: Number(extraFee),
          preferredCourier,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save pincode rule');
        return;
      }
      setFeedback(`Pincode rule ${data.rule.pincode} (${data.rule.city}) saved.`);
      setPincode('');
      setCity('');
      setStateName('');
      await loadData();
    } catch {
      setError('Network error saving pincode rule');
    } finally {
      setSavingPincode(false);
    }
  };

  const handleDeletePincode = async (pin: string) => {
    const res = await fetch(`/api/admin/shipping/pincodes/${pin}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback(`Deleted pincode rule ${pin}.`);
      await loadData();
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  const filteredPincodes = pincodeRules.filter((r) => {
    if (!pincodeSearch.trim()) return true;
    const s = pincodeSearch.trim().toLowerCase();
    return (
      r.pincode.includes(s) ||
      r.city.toLowerCase().includes(s) ||
      r.state.toLowerCase().includes(s)
    );
  });

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 8 · Logistics</div>
          <h1 className="admin-page-title">Shipping, COD &amp; Pincode Rules</h1>
        </div>
        <span className={shiprocketMode === 'live' ? 'badge badge-success' : 'badge badge-gold'}>
          Shiprocket Mode: {shiprocketMode.toUpperCase()}
        </span>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <form onSubmit={handleSaveShippingSettings} className="surface-card" style={{ display: 'grid', gap: 14 }}>
        <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
          Shipping Rates, Dispatch &amp; Shiprocket Config
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          <div className="form-group">
            <label className="form-label">Free Shipping Above (₹)</label>
            <input
              type="number"
              className="form-input"
              value={settings.free_shipping_threshold ?? '1499'}
              onChange={(e) =>
                setSettings((s) => ({ ...s, free_shipping_threshold: e.target.value }))
              }
            />
          </div>
          <div className="form-group">
            <label className="form-label">Standard Shipping Fee (₹)</label>
            <input
              type="number"
              className="form-input"
              value={settings.standard_shipping_fee ?? '99'}
              onChange={(e) =>
                setSettings((s) => ({ ...s, standard_shipping_fee: e.target.value }))
              }
            />
          </div>
          <div className="form-group">
            <label className="form-label">COD Max Order Cap (₹)</label>
            <input
              type="number"
              className="form-input"
              value={settings.cod_max_amount ?? '5000'}
              onChange={(e) => setSettings((s) => ({ ...s, cod_max_amount: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">COD Handling Fee (₹)</label>
            <input
              type="number"
              className="form-input"
              value={settings.cod_fee ?? '0'}
              onChange={(e) => setSettings((s) => ({ ...s, cod_fee: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Dispatch City</label>
            <input
              className="form-input"
              value={settings.dispatch_city ?? 'Kolkata'}
              onChange={(e) => setSettings((s) => ({ ...s, dispatch_city: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Dispatch State (GST Origin)</label>
            <input
              className="form-input"
              value={settings.dispatch_state ?? 'West Bengal'}
              onChange={(e) => setSettings((s) => ({ ...s, dispatch_state: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Shiprocket API Email</label>
            <input
              className="form-input"
              value={settings.shiprocket_email ?? ''}
              onChange={(e) => setSettings((s) => ({ ...s, shiprocket_email: e.target.value }))}
              placeholder="Leave blank for Sandbox"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Shiprocket API Password</label>
            <input
              type="password"
              className="form-input"
              value={settings.shiprocket_password ?? ''}
              onChange={(e) =>
                setSettings((s) => ({ ...s, shiprocket_password: e.target.value }))
              }
              placeholder="Masked / Blank = keep existing"
            />
          </div>
        </div>
        <div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingSettings}>
            {savingSettings ? 'Saving...' : 'Save Shipping Config'}
          </button>
        </div>
      </form>

      <div className="admin-grid-2">
        <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
              Pincode Rules ({filteredPincodes.length})
            </h2>
            <input
              className="form-input"
              style={{ maxWidth: 200 }}
              placeholder="Filter pincode/city..."
              value={pincodeSearch}
              onChange={(e) => setPincodeSearch(e.target.value)}
            />
          </div>
          <div className="data-table-wrap" style={{ maxHeight: 460 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pincode / City</th>
                  <th>ETA &amp; Courier</th>
                  <th>Flags &amp; Extra</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 24 }}>
                      Loading pincode rules...
                    </td>
                  </tr>
                ) : (
                  filteredPincodes.map((r) => (
                    <tr key={r.pincode}>
                      <td>
                        <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{r.pincode}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                          {r.city}, {r.state} ({r.zone})
                        </div>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <div>
                          {r.eta_days_min}–{r.eta_days_max} days
                        </div>
                        <div>{r.preferred_courier}</div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          <span className={r.is_serviceable ? 'badge badge-success' : 'badge badge-danger'}>
                            {r.is_serviceable ? 'Serviceable' : 'Blocked'}
                          </span>
                          <span className={r.cod_available ? 'badge badge-gold' : 'badge badge-neutral'}>
                            {r.cod_available ? 'COD Yes' : 'No COD'}
                          </span>
                        </div>
                        {r.extra_shipping_fee > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--color-muted)', marginTop: 2 }}>
                            Remote +{formatInr(r.extra_shipping_fee)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setPincode(r.pincode);
                              setCity(r.city);
                              setStateName(r.state);
                              setZone(r.zone);
                              setIsServiceable(r.is_serviceable === 1);
                              setCodAvailable(r.cod_available === 1);
                              setEtaMin(r.eta_days_min);
                              setEtaMax(r.eta_days_max);
                              setExtraFee(r.extra_shipping_fee);
                              setPreferredCourier(r.preferred_courier);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--color-danger)' }}
                            onClick={() => void handleDeletePincode(r.pincode)}
                          >
                            Del
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handleSavePincode} className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Add / Upsert Pincode Rule
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">6-Digit Pincode *</label>
              <input
                className="form-input"
                required
                pattern="[1-9][0-9]{5}"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="400001"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Zone</label>
              <select
                className="form-select"
                value={zone}
                onChange={(e) => setZone(e.target.value as PincodeZone)}
              >
                <option value="Metro">Metro</option>
                <option value="West">West</option>
                <option value="North">North</option>
                <option value="South">South</option>
                <option value="East">East</option>
                <option value="North-East">North-East</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">City *</label>
              <input
                className="form-input"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">State *</label>
              <input
                className="form-input"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">ETA Min (days)</label>
              <input
                type="number"
                min={1}
                className="form-input"
                value={etaMin}
                onChange={(e) => setEtaMin(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">ETA Max (days)</label>
              <input
                type="number"
                min={1}
                className="form-input"
                value={etaMax}
                onChange={(e) => setEtaMax(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Extra Fee (₹)</label>
              <input
                type="number"
                min={0}
                className="form-input"
                value={extraFee}
                onChange={(e) => setExtraFee(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Preferred Courier</label>
            <select
              className="form-select"
              value={preferredCourier}
              onChange={(e) => setPreferredCourier(e.target.value as CourierName)}
            >
              <option value="Delhivery">Delhivery</option>
              <option value="Blue Dart">Blue Dart</option>
              <option value="DTDC">DTDC</option>
              <option value="Xpressbees">Xpressbees</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={isServiceable}
                onChange={(e) => setIsServiceable(e.target.checked)}
              />
              Serviceable
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={codAvailable}
                onChange={(e) => setCodAvailable(e.target.checked)}
              />
              COD Available
            </label>
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingPincode}>
            {savingPincode ? 'Saving...' : 'Save Pincode Rule'}
          </button>
        </form>
      </div>
    </>
  );
}

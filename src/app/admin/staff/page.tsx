'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { ALL_STAFF_ROLES, formatDateTime } from '@/components/admin/admin-utils';
import type { SafeStaffUser, StaffRole } from '@/types/domain';

export default function AdminStaffPage() {
  const { staff: currentStaff } = useAdmin();
  const [staffList, setStaffList] = useState<SafeStaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRole>('Support');
  const [isActive, setIsActive] = useState(true);

  // Inline password reset state
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/staff', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load staff users');
        return;
      }
      setStaffList(data.staff || []);
    } catch {
      setError('Network error loading staff');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create staff user');
        return;
      }
      setFeedback(`Added staff account ${data.staff.email} (${data.staff.role}).`);
      setName('');
      setEmail('');
      setPassword('');
      await loadStaff();
    } catch {
      setError('Network error creating staff');
    } finally {
      setSaving(false);
    }
  };

  const handlePatchStaff = async (
    id: number,
    patch: { role?: StaffRole; isActive?: boolean; name?: string; password?: string }
  ) => {
    setError(null);
    setFeedback(null);
    const res = await fetch(`/api/admin/staff/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to update staff member');
      return false;
    }
    if (patch.password) {
      setFeedback(
        `Password reset for ${data.staff.email}. All active sessions for this staff member have been revoked.`
      );
    } else {
      setFeedback(`Updated ${data.staff.email} (${data.staff.role}).`);
    }
    await loadStaff();
    return true;
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent, staffId: number) => {
    e.preventDefault();
    if (resetPassword.length < 8) {
      setError('New password must be at least 8 characters');
      return;
    }
    setResetting(true);
    try {
      const ok = await handlePatchStaff(staffId, { password: resetPassword });
      if (ok) {
        setResetTargetId(null);
        setResetPassword('');
      }
    } catch {
      setError('Network error resetting staff password');
    } finally {
      setResetting(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 15 · Access Control</div>
          <h1 className="admin-page-title">Staff Accounts &amp; 5-Role RBAC</h1>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-grid-2">
        <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Team Directory ({staffList.length})
          </h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>
                      Loading staff...
                    </td>
                  </tr>
                ) : (
                  staffList.map((s) => (
                    <React.Fragment key={s.id}>
                      <tr>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {s.name}{' '}
                            {currentStaff?.id === s.id && (
                              <span className="badge badge-gold">You</span>
                            )}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{s.email}</div>
                        </td>
                        <td>
                          <select
                            className="form-select"
                            style={{ minWidth: 140 }}
                            value={s.role}
                            onChange={(e) =>
                              void handlePatchStaff(s.id, { role: e.target.value as StaffRole })
                            }
                          >
                            {ALL_STAFF_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <span className={s.is_active ? 'badge badge-success' : 'badge badge-danger'}>
                            {s.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td style={{ fontSize: 12 }}>{formatDateTime(s.last_login_at)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                if (resetTargetId === s.id) {
                                  setResetTargetId(null);
                                  setResetPassword('');
                                } else {
                                  setResetTargetId(s.id);
                                  setResetPassword('');
                                  setError(null);
                                }
                              }}
                            >
                              {resetTargetId === s.id ? 'Close Reset' : 'Reset Password'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                void handlePatchStaff(s.id, { isActive: s.is_active !== 1 })
                              }
                            >
                              {s.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {resetTargetId === s.id && (
                        <tr>
                          <td
                            colSpan={5}
                            style={{
                              background: 'var(--color-cream-dark, #f4ebdd)',
                              padding: '12px 14px',
                            }}
                          >
                            <form
                              onSubmit={(e) => void handleResetPasswordSubmit(e, s.id)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                flexWrap: 'wrap',
                              }}
                            >
                              <label
                                htmlFor={`reset-pass-${s.id}`}
                                style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-maroon)' }}
                              >
                                New Password for {s.email}:
                              </label>
                              <input
                                id={`reset-pass-${s.id}`}
                                type="password"
                                className="form-input"
                                style={{ maxWidth: 240 }}
                                required
                                minLength={8}
                                maxLength={72}
                                value={resetPassword}
                                onChange={(e) => setResetPassword(e.target.value)}
                                placeholder="Min 8 characters"
                              />
                              <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={resetting || resetPassword.length < 8}
                              >
                                {resetting ? 'Resetting...' : 'Set Password & Revoke Sessions'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setResetTargetId(null);
                                  setResetPassword('');
                                }}
                              >
                                Cancel
                              </button>
                            </form>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handleCreate} className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Add New Staff Member
          </h2>
          <div className="form-group">
            <label className="form-label">Full Name *</label>
            <input
              className="form-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Staff Email *</label>
            <input
              type="email"
              className="form-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@alnoorindia.in"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Initial Password (min 8 chars) *</label>
            <input
              type="password"
              className="form-input"
              required
              minLength={8}
              maxLength={72}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Assigned Role *</label>
            <select
              className="form-select"
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
            >
              {ALL_STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Account Active
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            {saving ? 'Creating...' : 'Create Staff Account'}
          </button>

          <div
            style={{
              marginTop: 8,
              paddingTop: 12,
              borderTop: '1px solid var(--color-border-cream)',
              fontSize: 12,
              color: 'var(--color-muted)',
              display: 'grid',
              gap: 4,
            }}
          >
            <strong style={{ color: 'var(--color-ink)' }}>5-Role RBAC Matrix Summary:</strong>
            <div>• <strong>Owner</strong>: All 23 permissions (Settings, Payments, Staff, GST)</div>
            <div>• <strong>Manager</strong>: All ops &amp; reports except Settings, Payments, Staff</div>
            <div>• <strong>Packing staff</strong>: Dashboard, Orders Pack/Ship AWB, Read Products</div>
            <div>• <strong>Support</strong>: COD Confirm, Cancel/RTO, Returns QC, Customers, Reviews &amp; Inquiries</div>
            <div>• <strong>Marketing</strong>: Collections, Discounts, Content, Reviews, Campaigns, Sales Reports</div>
          </div>
        </form>
      </div>
    </>
  );
}

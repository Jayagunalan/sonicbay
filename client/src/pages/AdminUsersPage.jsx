import { useCallback, useEffect, useRef, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import {
  approveAdminUser,
  changeAdminUserRole,
  deleteAdminUser,
  denyAdminUser,
  fetchAdminUserDetail,
  fetchAdminUsers,
  USE_MOCK,
} from '../services/api';
import {
  formatDateTime,
  formatNumber,
  formatPrice,
  initials,
  relativeTime,
  statusTone,
} from '../utils/formatters';
import { toNationalDigits } from '../utils/phone';
import { parseUserAgent } from '../utils/userAgent';

const PAGE_SIZE = 50;
const AUTO_REFRESH_MS = 15000;

const EMPTY_META = { total: 0, page: 1, pages: 1, limit: PAGE_SIZE };

const STATUS_META = {
  pending: { label: 'Pending', badge: 'badge--warning' },
  approved: { label: 'Approved', badge: 'badge--success' },
  denied: { label: 'Denied', badge: 'badge--discount' },
};

function statusInfo(status) {
  return STATUS_META[status] || { label: 'Unapproved', badge: 'badge--neutral' };
}

function roleLabel(role) {
  return role === 'admin' ? 'Admin' : 'Customer';
}

function avatarText(name) {
  return initials(name || '') || '?';
}

function displayMobile(raw) {
  const value = String(raw || '').trim();
  if (!value) return '—';
  const digits = toNationalDigits(value);
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return value;
}

export default function AdminUsersPage() {
  const { adminUser } = useAuth();
  const currentUserId = adminUser?.id || adminUser?._id || '';

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [meta, setMeta] = useState(EMPTY_META);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [role, setRole] = useState('all');
  const [activity, setActivity] = useState('all');
  const [sort, setSort] = useState('pending_first');
  const [page, setPage] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [copied, setCopied] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [toast, setToast] = useState('');

  const [denyTarget, setDenyTarget] = useState(null);
  const [denyReason, setDenyReason] = useState('');
  const [denyError, setDenyError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  const [roleTarget, setRoleTarget] = useState(null);
  const [roleError, setRoleError] = useState('');

  const requestSeq = useRef(0);
  const detailSeq = useRef(0);
  const copyTimer = useRef(null);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadUsers = useCallback(
    async ({ silent = false } = {}) => {
      const seq = ++requestSeq.current;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const data = await fetchAdminUsers({
          search: debouncedSearch,
          role,
          status,
          activity,
          sort,
          page,
          limit: PAGE_SIZE,
        });
        if (seq !== requestSeq.current) return false;
        setUsers(Array.isArray(data?.users) ? data.users : []);
        const nextSummary = data?.summary || null;
        setSummary(nextSummary);
        setMeta({
          total: Number(data?.total) || 0,
          page: Number(data?.page) || page,
          pages: Math.max(1, Number(data?.pages) || 1),
          limit: Number(data?.limit) || PAGE_SIZE,
        });
        window.dispatchEvent(
          new CustomEvent('sb:users-updated', {
            detail: { pendingCount: Number(nextSummary?.pendingCount) || 0 },
          }),
        );
        return true;
      } catch (err) {
        if (seq !== requestSeq.current) return false;
        setError(err?.message || 'Unable to load users right now.');
        return false;
      } finally {
        if (seq === requestSeq.current) {
          if (silent) setRefreshing(false);
          else setLoading(false);
        }
      }
    },
    [debouncedSearch, role, status, activity, sort, page],
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Sync when the tab regains focus or becomes visible again.
  useEffect(() => {
    const onFocus = () => loadUsers({ silent: true });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') loadUsers({ silent: true });
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadUsers]);

  // Optional 15-second auto-refresh, only while the tab is visible.
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadUsers({ silent: true });
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, loadUsers]);

  const closeDetail = useCallback(() => {
    detailSeq.current += 1;
    setSelectedId(null);
    setDetail(null);
    setDetailError('');
    setDetailLoading(false);
    setCopied(false);
  }, []);

  const openUser = useCallback(async (id) => {
    const seq = ++detailSeq.current;
    setSelectedId(id);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    setCopied(false);
    try {
      const data = await fetchAdminUserDetail(id);
      if (seq === detailSeq.current) setDetail(data);
    } catch (err) {
      if (seq === detailSeq.current) setDetailError(err?.message || 'Unable to load user details.');
    } finally {
      if (seq === detailSeq.current) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedId || denyTarget || roleTarget || deleteTarget) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closeDetail();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedId, denyTarget, roleTarget, deleteTarget, closeDetail]);

  const copyUserId = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard may be unavailable in non-secure contexts. */
    }
  };

  const handleRefresh = async () => {
    await loadUsers({ silent: true });
  };

  const isSelf = (user) => Boolean(currentUserId && String(user?._id) === String(currentUserId));

  const approve = async (user) => {
    if (!user || busyId) return;
    setBusyId(user._id);
    setActionError('');
    try {
      await approveAdminUser(user._id);
      setToast(`${user.name || 'Account'} approved`);
      await loadUsers({ silent: true });
      if (selectedId === user._id) await openUser(user._id);
    } catch (err) {
      setActionError(err?.message || 'Unable to approve this account.');
    } finally {
      setBusyId(null);
    }
  };

  const openDeny = (user) => {
    setDenyTarget(user);
    setDenyReason('');
    setDenyError('');
  };

  const closeDeny = () => {
    if (busyId) return;
    setDenyTarget(null);
    setDenyReason('');
    setDenyError('');
  };

  const confirmDeny = async () => {
    if (!denyTarget || busyId) return;
    setBusyId(denyTarget._id);
    setDenyError('');
    try {
      await denyAdminUser(denyTarget._id, denyReason.trim());
      setToast(`${denyTarget.name || 'Account'} denied`);
      setDenyTarget(null);
      setDenyReason('');
      await loadUsers({ silent: true });
      if (selectedId === denyTarget._id) await openUser(denyTarget._id);
    } catch (err) {
      setDenyError(err?.message || 'Unable to deny this account.');
    } finally {
      setBusyId(null);
    }
  };

  const openRoleChange = (user) => {
    setRoleTarget(user);
    setRoleError('');
  };

  const closeRoleChange = () => {
    if (busyId) return;
    setRoleTarget(null);
    setRoleError('');
  };

  const confirmRoleChange = async () => {
    if (!roleTarget || busyId) return;
    const target = roleTarget;
    const nextRole = target.role === 'admin' ? 'customer' : 'admin';
    setBusyId(target._id);
    setRoleError('');
    try {
      const data = await changeAdminUserRole(target._id, nextRole);
      const updatedUser = data?.user || null;
      const nextSummary = data?.summary || null;
      if (nextSummary) {
        setSummary(nextSummary);
        window.dispatchEvent(
          new CustomEvent('sb:users-updated', {
            detail: { pendingCount: Number(nextSummary.pendingCount) || 0 },
          }),
        );
      }
      if (updatedUser) {
        setUsers((prev) =>
          prev.map((user) =>
            String(user._id) === String(updatedUser._id)
              ? {
                  ...user,
                  ...updatedUser,
                  orderCount: updatedUser.orderCount ?? user.orderCount,
                  totalSpent: updatedUser.totalSpent ?? user.totalSpent,
                }
              : user,
          ),
        );
        setDetail((prev) =>
          prev?.user && String(prev.user._id) === String(updatedUser._id)
            ? { ...prev, user: { ...prev.user, ...updatedUser } }
            : prev,
        );
      }
      const name = updatedUser?.name || target.name || 'Account';
      setToast(
        nextRole === 'admin'
          ? `Updated ${name} to Admin. They should sign in at /admin/login to access the Admin Portal (customer and admin sessions are separate).`
          : `Updated ${name} to User.`,
      );
      setRoleTarget(null);
      await loadUsers({ silent: true });
    } catch (err) {
      setRoleError(err?.message || 'Unable to update this role.');
    } finally {
      setBusyId(null);
    }
  };

  const openDelete = (user) => {
    setDeleteTarget(user);
    setDeleteError('');
  };

  const closeDelete = () => {
    if (busyId) return;
    setDeleteTarget(null);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    if (!deleteTarget || busyId) return;
    setBusyId(deleteTarget._id);
    setDeleteError('');
    try {
      await deleteAdminUser(deleteTarget._id);
      setToast(`${deleteTarget.name || 'Account'} deleted`);
      const wasSelected = selectedId === deleteTarget._id;
      setDeleteTarget(null);
      if (wasSelected) closeDetail();
      await loadUsers({ silent: true });
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete this account.');
    } finally {
      setBusyId(null);
    }
  };

  const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const end = Math.min(meta.total, meta.page * meta.limit);
  const hasFilters =
    Boolean(search.trim()) || status !== 'all' || role !== 'all' || activity !== 'all' || sort !== 'pending_first';
  const selectedUser = detail?.user || null;
  const history = detail?.loginHistory || [];
  const detailOrders = detail?.orders || [];

  const summaryCards = summary
    ? [
        {
          label: 'Total Users',
          value: formatNumber(summary.totalUsers),
          hint: `${formatNumber(summary.customerCount)} customers • ${formatNumber(summary.adminCount)} admins`,
          hintClass: 'kpi__hint--muted',
          pending: false,
        },
        {
          label: 'Pending Approval',
          value: formatNumber(summary.pendingCount),
          hint: 'awaiting review',
          hintClass: 'kpi__hint--muted',
          pending: true,
        },
        {
          label: 'Approved',
          value: formatNumber(summary.approvedCount),
          hint: 'active accounts',
          hintClass: 'kpi__hint--info',
          pending: false,
        },
        {
          label: 'Denied',
          value: formatNumber(summary.deniedCount),
          hint: 'blocked accounts',
          hintClass: 'kpi__hint--muted',
          pending: false,
        },
      ]
    : [];

  const tabs = [
    { id: 'all', label: 'All', count: summary?.totalUsers ?? 0 },
    { id: 'pending', label: 'Pending', count: summary?.pendingCount ?? 0 },
    { id: 'approved', label: 'Approved', count: summary?.approvedCount ?? 0 },
    { id: 'denied', label: 'Denied', count: summary?.deniedCount ?? 0 },
  ];

  const roleNext = roleTarget?.role === 'admin' ? 'customer' : 'admin';
  const roleNextLabel = roleNext === 'admin' ? 'Admin' : 'User';

  const renderRowActions = (user, inDrawer = false) => {
    const isBusy = busyId === user._id;
    const self = isSelf(user);
    const userStatus = user.approvalStatus;

    if (self) {
      return <span className="body-sm muted">Current session</span>;
    }

    return (
      <span className={`admin-users__actions${inDrawer ? ' admin-users__actions--drawer' : ''}`}>
        {userStatus !== 'approved' && (
          <button
            type="button"
            className="btn btn--sm admin-users__approve-btn"
            disabled={isBusy}
            onClick={(event) => {
              event.stopPropagation();
              approve(user);
            }}
          >
            {isBusy ? 'Working…' : 'Approve'}
          </button>
        )}
        {userStatus !== 'denied' && (
          <button
            type="button"
            className="btn btn--sm btn--ghost admin-users__deny-btn"
            disabled={isBusy}
            onClick={(event) => {
              event.stopPropagation();
              openDeny(user);
            }}
          >
            Deny
          </button>
        )}
        {userStatus === 'approved' && (
          <button
            type="button"
            className={`btn btn--sm btn--ghost ${
              user.role === 'admin' ? 'admin-users__demote-btn' : 'admin-users__promote-btn'
            }`}
            disabled={isBusy}
            onClick={(event) => {
              event.stopPropagation();
              openRoleChange(user);
            }}
          >
            {user.role === 'admin' ? 'Make User' : 'Make Admin'}
          </button>
        )}
        <button
          type="button"
          className="btn btn--sm btn--ghost admin-detail__danger-btn"
          disabled={isBusy}
          onClick={(event) => {
            event.stopPropagation();
            openDelete(user);
          }}
        >
          Delete
        </button>
        {!inDrawer && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={(event) => {
              event.stopPropagation();
              openUser(user._id);
            }}
          >
            Details
          </button>
        )}
        {inDrawer && userStatus !== 'approved' && (
          <span className="body-sm muted">Approve account to change role</span>
        )}
      </span>
    );
  };

  return (
    <AdminLayout
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search by name, email, or +91 mobile..."
      actions={
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      }
    >
      <main className="admin__content">
        <div className="admin__page-head">
          <h1>Users</h1>
          <span className="admin__status">
            DATA STATUS: {USE_MOCK ? 'LOCAL MOCK' : 'LIVE MONGODB'} • {formatNumber(meta.total)} accounts shown
          </span>
        </div>

        {USE_MOCK && (
          <div className="admin-users__notice" role="status">
            Live MongoDB sign-in tracking is off because mock data is enabled. Set{' '}
            <code>VITE_USE_MOCK_DATA=false</code> in <code>client/.env</code> and restart the client to
            record and review real accounts and sign-ins.
          </div>
        )}

        {loading && !summary ? (
          <div className="kpis" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div className="skeleton" key={index} style={{ height: 96 }} />
            ))}
          </div>
        ) : summaryCards.length ? (
          <section className="kpis" aria-label="User metrics">
            {summaryCards.map((card) => (
              <article
                className={`kpi${card.pending && Number(summary?.pendingCount) > 0 ? ' admin-detail__kpi--pending' : ''}`}
                key={card.label}
              >
                <span className="kpi__label">{card.label}</span>
                <span className="kpi__value">{card.value}</span>
                <span className={`kpi__hint ${card.hintClass} tabular`}>{card.hint}</span>
              </article>
            ))}
          </section>
        ) : null}

        <div className="admin-filters admin-users__filters">
          <div className="admin-detail__tabs" role="tablist" aria-label="Filter accounts by status">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={status === tab.id}
                className={`admin-detail__tab${status === tab.id ? ' admin-detail__tab--active' : ''}`}
                onClick={() => {
                  setStatus(tab.id);
                  setPage(1);
                }}
              >
                {tab.label}
                <span className="admin-detail__tab-count">{formatNumber(tab.count)}</span>
              </button>
            ))}
          </div>
          <div className="admin-users__search">
            <Icon name="search" size={15} />
            <input
              className="input"
              type="search"
              placeholder="Search by name, email, or +91 mobile..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search accounts by name, email, or mobile"
            />
          </div>
          <select
            className="select"
            aria-label="Filter accounts by role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Roles</option>
            <option value="customer">Customers</option>
            <option value="admin">Admins</option>
          </select>
          <select
            className="select"
            aria-label="Filter accounts by activity"
            value={activity}
            onChange={(event) => {
              setActivity(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Activity</option>
            <option value="signed_in">Signed In</option>
            <option value="never_signed_in">Never Signed In</option>
          </select>
          <select
            className="select"
            aria-label="Sort accounts"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="pending_first">Pending First</option>
            <option value="recent_activity">Recent Activity</option>
            <option value="newest">Newest Accounts</option>
            <option value="most_logins">Most Sign-Ins</option>
            <option value="name">Name A–Z</option>
          </select>
          <div className="admin-users__auto">
            <button
              type="button"
              role="switch"
              aria-checked={autoRefresh}
              aria-label="Auto-refresh users every 15 seconds"
              className={`toggle${autoRefresh ? ' toggle--on' : ''}`}
              onClick={() => setAutoRefresh((value) => !value)}
            />
            <span>Auto-refresh</span>
          </div>
        </div>

        {error && users.length > 0 && (
          <div className="admin-users__error" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={handleRefresh}>
              Retry
            </button>
          </div>
        )}

        {actionError && (
          <div className="admin-users__error" role="alert">
            <span>{actionError}</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setActionError('')}>
              Dismiss
            </button>
          </div>
        )}

        <section className="admin-panel" aria-label="Accounts list">
          <div className="admin-panel__head">
            <div>
              <h2>All Accounts</h2>
              <p>
                {formatNumber(meta.total)} account{meta.total === 1 ? '' : 's'}{' '}
                {meta.total === 1 ? 'matches' : 'match'} the current filters
              </p>
            </div>
            <span className="body-sm muted">Approval changes apply immediately</span>
          </div>

          {loading && users.length === 0 ? (
            <div className="admin-panel__body">
              <div className="skeleton" style={{ height: 220 }} />
            </div>
          ) : error && users.length === 0 ? (
            <div className="admin-panel__body">
              <EmptyState
                icon="error"
                title="Unable to load users"
                text={error}
                action={
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => loadUsers()}>
                    Retry
                  </button>
                }
              />
            </div>
          ) : users.length === 0 ? (
            <div className="admin-panel__body">
              <EmptyState
                icon="users"
                title="No accounts match this view"
                text={
                  hasFilters
                    ? 'Try a different search, role, status, or activity filter.'
                    : 'Accounts will appear here after signup.'
                }
                action={
                  hasFilters ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setSearch('');
                        setDebouncedSearch('');
                        setStatus('all');
                        setRole('all');
                        setActivity('all');
                        setSort('pending_first');
                        setPage(1);
                      }}
                    >
                      Clear filters
                    </button>
                  ) : null
                }
              />
            </div>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Email</th>
                      <th>Mobile</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th>Last Sign In</th>
                      <th>Sign-Ins / Orders</th>
                      <th className="table__actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => {
                      const info = statusInfo(user.approvalStatus);
                      return (
                        <tr
                          key={user._id}
                          className="admin-users__row"
                          tabIndex={0}
                          onClick={() => openUser(user._id)}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              openUser(user._id);
                            }
                          }}
                        >
                          <td>
                            <div className="admin-users__user-cell">
                              <span
                                className={`admin-users__avatar${user.role === 'admin' ? ' admin-users__avatar--admin' : ''}`}
                              >
                                {avatarText(user.name)}
                              </span>
                              <button
                                type="button"
                                className="admin-users__name admin-users__name-btn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openUser(user._id);
                                }}
                              >
                                {user.name || '—'}
                                {isSelf(user) && <span className="admin-detail__you"> (You)</span>}
                              </button>
                            </div>
                          </td>
                          <td>{user.email || '—'}</td>
                          <td className="admin-users__mobile">{displayMobile(user.phone)}</td>
                          <td>
                            <span className={`badge ${user.role === 'admin' ? 'badge--outline' : 'badge--neutral'}`}>
                              {roleLabel(user.role)}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${info.badge}`}>{info.label}</span>
                          </td>
                          <td className="muted">{formatDateTime(user.createdAt)}</td>
                          <td>
                            {user.lastLoginAt ? (
                              <>
                                <span className="label-md">{relativeTime(user.lastLoginAt)}</span>
                                <br />
                                <span className="body-sm muted">{formatDateTime(user.lastLoginAt)}</span>
                              </>
                            ) : (
                              <span className="muted">Never</span>
                            )}
                          </td>
                          <td className="tabular">
                            {formatNumber(user.loginCount || 0)} / {formatNumber(user.orderCount || 0)}
                          </td>
                          <td className="table__actions">{renderRowActions(user)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="admin-users__pagination">
                <span>
                  Showing {formatNumber(start)}–{formatNumber(end)} of {formatNumber(meta.total)} accounts
                </span>
                <div className="admin-users__pager">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={meta.page <= 1}
                    onClick={() => setPage(Math.max(1, meta.page - 1))}
                  >
                    Previous
                  </button>
                  <span className="label-md tabular">
                    Page {meta.page} of {meta.pages}
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={meta.page >= meta.pages}
                    onClick={() => setPage(Math.min(meta.pages, meta.page + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {selectedId && (
        <div
          className="overlay drawer-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetail();
          }}
        >
          <aside className="drawer admin-users__drawer" role="dialog" aria-modal="true" aria-label="User details">
            <div className="admin-users__drawer-head">
              <span className="label-sm muted">USER DETAILS</span>
              <button
                type="button"
                className="modal__close"
                onClick={closeDetail}
                aria-label="Close user details"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {detailLoading ? (
              <>
                <div className="skeleton" style={{ height: 64 }} />
                <div className="skeleton" style={{ height: 44 }} />
                <div className="skeleton" style={{ height: 128 }} />
                <div className="skeleton" style={{ height: 120 }} />
              </>
            ) : detailError ? (
              <EmptyState
                icon="error"
                title="Unable to load user"
                text={detailError}
                action={
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => openUser(selectedId)}
                  >
                    Retry
                  </button>
                }
              />
            ) : selectedUser ? (
              <>
                <div className="admin-users__identity">
                  <span
                    className={`admin-users__avatar admin-users__avatar--lg${selectedUser.role === 'admin' ? ' admin-users__avatar--admin' : ''}`}
                  >
                    {avatarText(selectedUser.name)}
                  </span>
                  <div className="admin-users__identity-text">
                    <div className="admin-users__identity-name">
                      <h2>
                        {selectedUser.name}
                        {isSelf(selectedUser) && <span className="admin-detail__you"> (You)</span>}
                      </h2>
                      <span className={`badge ${selectedUser.role === 'admin' ? 'badge--outline' : 'badge--neutral'}`}>
                        {roleLabel(selectedUser.role)}
                      </span>
                      <span className={`badge ${statusInfo(selectedUser.approvalStatus).badge}`}>
                        {statusInfo(selectedUser.approvalStatus).label}
                      </span>
                    </div>
                    <div className="admin-users__identity-meta">
                      <span>{selectedUser.email || '—'}</span>
                      <span>{displayMobile(selectedUser.phone)}</span>
                    </div>
                  </div>
                </div>

                <div className="admin-users__id">
                  <span className="label-sm muted">USER ID</span>
                  <code title={selectedUser._id}>{selectedUser._id}</code>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => copyUserId(selectedUser._id)}
                  >
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className="admin-users__stats">
                  <div className="admin-users__stat">
                    <span>Last Sign In</span>
                    <strong>
                      {selectedUser.lastLoginAt
                        ? `${relativeTime(selectedUser.lastLoginAt)} • ${formatDateTime(selectedUser.lastLoginAt)}`
                        : 'Never signed in yet'}
                    </strong>
                  </div>
                  <div className="admin-users__stat">
                    <span>Last Portal</span>
                    <strong>
                      {selectedUser.lastLoginPortal
                        ? selectedUser.lastLoginPortal === 'admin'
                          ? 'Admin'
                          : 'Customer'
                        : '—'}
                    </strong>
                  </div>
                  <div className="admin-users__stat">
                    <span>Total Sign-Ins</span>
                    <strong>{formatNumber(selectedUser.loginCount || 0)}</strong>
                  </div>
                  <div className="admin-users__stat">
                    <span>Orders</span>
                    <strong>{formatNumber(detail.orderCount ?? selectedUser.orderCount ?? 0)}</strong>
                  </div>
                  <div className="admin-users__stat">
                    <span>Total Spent (₹)</span>
                    <strong>{formatPrice(detail.totalSpent ?? selectedUser.totalSpent ?? 0)}</strong>
                  </div>
                </div>

                <div className="admin-detail__drawer-actions">{renderRowActions(selectedUser, true)}</div>

                <section className="admin-users__section" aria-label="Approval timeline">
                  <h3>Approval Timeline</h3>
                  <div className="admin-users__stats">
                    <div className="admin-users__stat">
                      <span>Requested / Created</span>
                      <strong>
                        {formatDateTime(selectedUser.approvalRequestedAt || selectedUser.createdAt)}
                      </strong>
                    </div>
                    <div className="admin-users__stat">
                      <span>Current Status</span>
                      <strong>{statusInfo(selectedUser.approvalStatus).label}</strong>
                    </div>
                    {selectedUser.reviewedAt && (
                      <div className="admin-users__stat">
                        <span>
                          {selectedUser.approvalStatus === 'denied' ? 'Denied By' : 'Approved By'}
                        </span>
                        <strong>
                          {selectedUser.reviewedBy
                            ? `${selectedUser.reviewedBy.name || 'Admin'}${
                                selectedUser.reviewedBy.email
                                  ? ` (${selectedUser.reviewedBy.email})`
                                  : ''
                              }`
                            : 'Admin'}
                        </strong>
                      </div>
                    )}
                    {selectedUser.reviewedAt && (
                      <div className="admin-users__stat">
                        <span>
                          {selectedUser.approvalStatus === 'denied' ? 'Denied At' : 'Approved At'}
                        </span>
                        <strong>{formatDateTime(selectedUser.reviewedAt)}</strong>
                      </div>
                    )}
                    {selectedUser.approvalStatus === 'denied' && (
                      <div className="admin-users__stat">
                        <span>Denial Reason</span>
                        <strong>{selectedUser.denialReason || 'No reason given.'}</strong>
                      </div>
                    )}
                  </div>
                </section>

                <section className="admin-users__section" aria-label="Recent sign-in activity">
                  <h3>
                    Recent Sign-In Activity
                    {history.length > 0 && (
                      <span className="admin-users__section-note">{history.length} recent</span>
                    )}
                  </h3>
                  {history.length === 0 ? (
                    <p className="admin-users__empty-note">
                      {selectedUser.lastLoginAt || selectedUser.loginCount > 0
                        ? 'No sign-in history is stored yet for this account. New sign-ins will appear here from now on.'
                        : 'No sign-ins recorded yet.'}
                    </p>
                  ) : (
                    <div className="admin-users__timeline">
                      {history.map((entry, index) => (
                        <div className="admin-users__event" key={`${entry.at}-${index}`}>
                          <span className="admin-users__event-dot" />
                          <div className="admin-users__event-main">
                            <div className="admin-users__event-top">
                              <span className="admin-users__event-time">{formatDateTime(entry.at)}</span>
                              <span
                                className={`badge ${entry.portal === 'admin' ? 'badge--outline' : 'badge--success'}`}
                              >
                                {entry.portal === 'admin' ? 'Admin' : 'Customer'}
                              </span>
                            </div>
                            <span className="admin-users__event-device">
                              {parseUserAgent(entry.userAgent)}
                            </span>
                            <span className="admin-users__event-meta">
                              IP: {entry.ip || 'Unknown'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {detailOrders.length > 0 && (
                  <section className="admin-users__section" aria-label="Recent orders">
                    <h3>
                      Recent Orders
                      <span className="admin-users__section-note">{detailOrders.length} total</span>
                    </h3>
                    <div className="admin-users__orders">
                      {detailOrders.map((order) => (
                        <div className="admin-users__order" key={order._id || order.orderNumber}>
                          <div className="admin-users__order-main">
                            <span className="mono-sm">#{order.orderNumber}</span>
                            <span className="body-sm muted">
                              {formatDateTime(order.createdAt)} • {formatNumber(order.itemCount || 0)} item
                              {(order.itemCount || 0) === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="admin-users__order-side">
                            <span className={`badge ${statusTone(order.status)}`}>{order.status}</span>
                            <span className="label-md tabular">{formatPrice(order.total)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <EmptyState icon="users" title="No user selected" text="Close this panel and select a user." />
            )}
          </aside>
        </div>
      )}

      <Modal
        open={Boolean(denyTarget)}
        onClose={closeDeny}
        title={`Deny ${denyTarget?.name || 'account'}?`}
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={closeDeny} disabled={Boolean(busyId)}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger btn--sm" onClick={confirmDeny} disabled={Boolean(busyId)}>
              {busyId ? 'Denying…' : 'Confirm Deny'}
            </button>
          </>
        }
      >
        {denyTarget && (
          <div className="admin-users__modal-target">
            <strong>{denyTarget.name || '—'}</strong>
            <span>{denyTarget.email || '—'}</span>
            <span className={`badge ${denyTarget.role === 'admin' ? 'badge--outline' : 'badge--neutral'}`}>
              {roleLabel(denyTarget.role)}
            </span>
          </div>
        )}
        <p className="body-sm muted">
          This account will be blocked from signing in and any active session is revoked immediately. You
          can approve it again later.
        </p>
        <label className="field">
          <span className="field__label">Reason for denying (optional)</span>
          <textarea
            className="textarea"
            rows={3}
            maxLength={300}
            placeholder="Tell the account owner why access was denied"
            value={denyReason}
            onChange={(event) => setDenyReason(event.target.value)}
          />
        </label>
        <div className="admin-detail__char-count">{denyReason.length}/300</div>
        {denyError && <p className="field__error">{denyError}</p>}
      </Modal>

      <Modal
        open={Boolean(roleTarget)}
        onClose={closeRoleChange}
        title={roleNext === 'admin' ? 'Make Admin' : 'Make User'}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={closeRoleChange}
              disabled={Boolean(busyId)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={confirmRoleChange}
              disabled={Boolean(busyId)}
            >
              {busyId
                ? 'Updating…'
                : roleNext === 'admin'
                  ? 'Confirm: Make Admin'
                  : 'Confirm: Make User'}
            </button>
          </>
        }
      >
        {roleTarget && (
          <>
            <div className="admin-users__modal-target">
              <strong>{roleTarget.name || '—'}</strong>
              <span>{roleTarget.email || '—'}</span>
            </div>
            <div className="admin-users__role-transition">
              <span className={`badge ${roleTarget.role === 'admin' ? 'badge--outline' : 'badge--neutral'}`}>
                {roleLabel(roleTarget.role)}
              </span>
              <span className="admin-users__role-arrow" aria-hidden="true">
                →
              </span>
              <span className={`badge ${roleNext === 'admin' ? 'badge--outline' : 'badge--neutral'}`}>
                {roleNextLabel}
              </span>
            </div>
            <p className="body-sm muted">
              {roleNext === 'admin'
                ? 'This user will gain full access to the SonicBay Admin Portal (Overview, Products, Orders, and Users) and can sign in at /admin/login.'
                : 'This account will immediately lose Admin Portal access and will only have standard customer access.'}
            </p>
          </>
        )}
        {roleError && <p className="field__error">{roleError}</p>}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={closeDelete}
        title={`Delete ${deleteTarget?.name || 'account'}?`}
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={closeDelete} disabled={Boolean(busyId)}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger btn--sm" onClick={confirmDelete} disabled={Boolean(busyId)}>
              {busyId ? 'Deleting…' : 'Delete Account'}
            </button>
          </>
        }
      >
        {deleteTarget && (
          <div className="admin-users__modal-target">
            <strong>{deleteTarget.name || '—'}</strong>
            <span>{deleteTarget.email || '—'}</span>
            <span className={`badge ${deleteTarget.role === 'admin' ? 'badge--outline' : 'badge--neutral'}`}>
              {roleLabel(deleteTarget.role)}
            </span>
            <span className={`badge ${statusInfo(deleteTarget.approvalStatus).badge}`}>
              {statusInfo(deleteTarget.approvalStatus).label}
            </span>
          </div>
        )}
        <p className="body-sm muted">
          This permanently removes the login account from MongoDB and revokes any active session. Past order
          records stay intact for reporting.
        </p>
        {deleteError && <p className="field__error">{deleteError}</p>}
      </Modal>

      <Toast message={toast} onClose={() => setToast('')} />
    </AdminLayout>
  );
}

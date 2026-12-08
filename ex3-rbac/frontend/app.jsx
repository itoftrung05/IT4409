const { useEffect, useRef, useState } = React;
const TOKEN = 'rbac.accessToken';
const apiBase = location.hostname === 'trung-it4409.id.vn'
  ? document.querySelector('meta[name="pages-api-base"]').content
  : document.querySelector('meta[name="api-base"]').content;
const api = axios.create({
  baseURL: apiBase,
  timeout: 10000,
});

api.interceptors.request.use(config => {
  if (config.url !== '/auth/tokens') {
    const token = sessionStorage.getItem(TOKEN);
    config.rbacToken = token;
    if (token) config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
});

api.interceptors.response.use(response => response, error => {
  if (error.config && error.config.url !== '/auth/tokens' && error.config.rbacToken === sessionStorage.getItem(TOKEN)) {
    if (error.response?.status === 401) {
      sessionStorage.removeItem(TOKEN);
      window.dispatchEvent(new Event('rbac:expired'));
    }
    if (error.response?.status === 403 && error.config?.url !== '/me') {
      window.dispatchEvent(new Event('rbac:refresh'));
    }
  }
  throw error;
});

function errorText(error) {
  return error.response?.data?.error?.message ?? 'Không kết nối được máy chủ. Vui lòng thử lại.';
}

function fieldErrors(error) {
  const details = error.response?.data?.error?.details ?? [];
  if (error.response?.data?.error?.code === 'EMAIL_ALREADY_EXISTS') return { email: errorText(error) };
  return Object.fromEntries(details.map(({ field, message }) => [field, message]));
}

const can = (me, permission) => me.permissions.includes(permission);
const canAssign = (me, role) => role.permissions.every(permission => can(me, permission));
const statusText = { active: 'Hoạt động', locked: 'Đã khóa' };
const groupName = { users: 'Người dùng', roles: 'Vai trò', permissions: 'Quyền' };

function initials(name) {
  return name.trim().split(/\s+/).slice(-2).map(word => word[0]?.toUpperCase()).join('');
}

function Tags({ roles }) {
  return roles.length ? <div className="tags">{roles.map(role => <span className="tag" key={role.id}>{role.name}</span>)}</div> : <span className="muted">Chưa gán</span>;
}

function Field({ label, error, children }) {
  const id = React.useId();
  return <label className="field">
    <span>{label}</span>
    {React.cloneElement(children, { 'aria-invalid': !!error, 'aria-describedby': error ? id : undefined })}
    {error && <small id={id} className="error">{error}</small>}
  </label>;
}

function Dialog({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="dialog-title">
    <div className="dialog-header">
      <h2 id="dialog-title">{title}</h2>
      <button className="ghost close" onClick={close} type="button" aria-label="Đóng">×</button>
    </div>
    {children}
  </dialog>;
}

function FormFooter({ close, busy, label = 'Lưu' }) {
  return <footer className="dialog-footer">
    <button className="ghost" type="button" onClick={close}>Hủy</button>
    <button className="primary" disabled={busy}>{busy ? 'Đang lưu…' : label}</button>
  </footer>;
}

function Login({ onLogin, notice }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!apiBase) {
      setError('API chưa được cấu hình cho bản GitHub Pages.');
      return;
    }
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await onLogin(data.get('email').trim().toLowerCase(), data.get('password'));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return <main className="login-shell">
    <section className="login-form">
      <h1>Quản lý người dùng và phân quyền</h1>
      <h2>Đăng nhập</h2>
      <form onSubmit={submit}>
        <Field label="Email"><input name="email" type="email" autoComplete="username" placeholder="ten@example.com" required /></Field>
        <Field label="Mật khẩu"><input name="password" type="password" autoComplete="current-password" placeholder="Nhập mật khẩu" required /></Field>
        {(error || notice) && <p role="alert" className="banner error">{error || notice}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
      </form>
    </section>
  </main>;
}

const loadingList = { value: null, loading: true, error: '' };

function useListing(path, params, revision, notify) {
  const key = JSON.stringify(params);
  const requestKey = JSON.stringify([path, key, revision]);
  const [state, setState] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get(path, { params: JSON.parse(key), signal: controller.signal });
        if (!controller.signal.aborted) setState({ requestKey, value: data, loading: false, error: '' });
      } catch (err) {
        if (!controller.signal.aborted) {
          setState({ requestKey, value: null, loading: false, error: errorText(err) });
          if (err.response?.status === 403) notify(errorText(err), true);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [path, key, requestKey]);
  return state?.requestKey === requestKey ? state : loadingList;
}

function useDebouncedSearch() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timeout = setTimeout(() => {
      const value = draft.trim();
      setQuery(value.length >= 2 ? value : '');
    }, 400);
    return () => clearTimeout(timeout);
  }, [draft]);
  return { draft, query, setDraft };
}

function Pagination({ meta, page, setPage, limit, changeLimit }) {
  const max = Math.max(meta?.totalPages ?? 1, 1);
  useEffect(() => {
    if (meta && page > max) setPage(max);
  }, [meta, max, page]);
  return <footer className="pagination">
    <div>
      <label>Dòng mỗi trang <select aria-label="Dòng mỗi trang" value={limit} onChange={event => changeLimit(Number(event.target.value))}>
        {[5, 10, 20].map(size => <option key={size}>{size}</option>)}
      </select></label>
      <span className="muted">Tổng {meta?.totalItems ?? 0}</span>
    </div>
    <div>
      <button disabled={page <= 1} aria-label="Trang trước" onClick={() => setPage(page - 1)}>‹</button>
      <span>Trang {meta ? Math.min(page, max) + '/' + max : page}</span>
      <button disabled={page >= max} aria-label="Trang sau" onClick={() => setPage(page + 1)}>›</button>
    </div>
  </footer>;
}

async function allRoles() {
  const { data: first } = await api.get('/roles', { params: { limit: 100 } });
  const requests = Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) =>
    api.get('/roles', { params: { limit: 100, page: index + 2 } }));
  const later = await Promise.all(requests);
  return [...first.data, ...later.flatMap(response => response.data.data)];
}

function UsersPage({ me, notify, refreshProfile }) {
  const { draft, query, setDraft } = useDebouncedSearch();
  const [filters, setFilters] = useState({ status: '', roleId: '', sort: '-createdAt', limit: 10 });
  const [paging, setPaging] = useState({ query: '', page: 1 });
  const page = paging.query === query ? paging.page : 1;
  const setPage = page => setPaging({ query, page });
  const [revision, setRevision] = useState(0);
  const [roles, setRoles] = useState([]);
  const [modal, setModal] = useState(null);
  const [rolesError, setRolesError] = useState('');
  const [rolesLoading, setRolesLoading] = useState(true);
  const { value, loading, error } = useListing('/users', {
    q: query || undefined, status: filters.status || undefined, roleId: filters.roleId || undefined,
    sort: filters.sort, page, limit: filters.limit,
  }, revision, notify);

  useEffect(() => {
    if (!can(me, 'roles:read')) return;
    let canceled = false;
    async function load() {
      setRolesLoading(true);
      setRolesError('');
      try {
        const data = await allRoles();
        if (!canceled) setRoles(data);
      } catch (err) {
        if (!canceled) setRolesError(errorText(err));
      } finally {
        if (!canceled) setRolesLoading(false);
      }
    }
    void load();
    return () => { canceled = true; };
  }, [me.permissions.join(','), revision]);

  const reload = () => setRevision(value => value + 1);
  function filter(name, value) {
    setFilters(current => ({ ...current, [name]: value }));
    setPage(1);
  }
  async function mutate(kind, user) {
    try {
      if (kind === 'delete') await api.delete('/users/' + user.id);
      else await api.patch('/users/' + user.id, { status: user.status === 'active' ? 'locked' : 'active' });
      notify(kind === 'delete' ? 'Đã xóa người dùng.' : 'Đã cập nhật trạng thái.');
    } catch (err) {
      notify(errorText(err), true);
    } finally {
      setModal(null);
      reload();
    }
  }
  async function saved(message) {
    setModal(null);
    reload();
    notify(message);
    await refreshProfile();
  }

  return <>
    <div className="page-heading">
      <h1>Người dùng</h1>
      {can(me, 'users:create') && <button className="primary" onClick={() => setModal({ kind: 'form' })}>+ Thêm người dùng</button>}
    </div>
    <section className="panel">
      <div className="toolbar">
        <input type="search" aria-label="Tìm người dùng" placeholder="Tìm theo họ tên hoặc email" maxLength={200} value={draft} onChange={event => setDraft(event.target.value)} />
        <select aria-label="Trạng thái" value={filters.status} onChange={event => filter('status', event.target.value)}>
          <option value="">Mọi trạng thái</option><option value="active">Hoạt động</option><option value="locked">Đã khóa</option>
        </select>
        {can(me, 'roles:read') && <select aria-label="Lọc vai trò" value={filters.roleId} onChange={event => filter('roleId', event.target.value)}>
          <option value="">Mọi vai trò</option>{roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select>}
        <select aria-label="Sắp xếp người dùng" value={filters.sort} onChange={event => filter('sort', event.target.value)}>
          <option value="-createdAt">Mới nhất</option><option value="fullName">Theo họ tên</option><option value="email">Theo email</option><option value="-lastLoginAt">Đăng nhập gần đây</option>
        </select>
      </div>
      {rolesError && <p className="banner error" role="alert">{rolesError}</p>}
      {error ? <p className="empty error" role="alert">{error} <button onClick={reload}>Thử lại</button></p> :
        <div className="table-scroll" tabIndex={0} aria-label="Bảng người dùng">
          <table>
            <thead><tr><th>STT</th><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="6" className="empty">Đang tải người dùng…</td></tr> :
                !value?.data.length ? <tr><td colSpan="6" className="empty">Không tìm thấy người dùng.</td></tr> :
                value.data.map((user, index) => <tr key={user.id}>
                  <td className="muted">{(page - 1) * filters.limit + index + 1}</td>
                  <td><strong>{user.fullName}</strong>{user.id === me.id && <small className="muted"> (bạn)</small>}</td>
                  <td className="email">{user.email}</td>
                  <td><Tags roles={user.roles}/></td>
                  <td><span className={'status ' + user.status}>{statusText[user.status]}</span></td>
                  <td><div className="actions">
                    {can(me, 'users:update') && <button onClick={() => setModal({ kind: 'form', user })}>Sửa</button>}
                    {can(me, 'roles:read') && can(me, 'roles:assign') && <button disabled={rolesLoading || !!rolesError} onClick={() => setModal({ kind: 'assign', user })}>Vai trò</button>}
                    {can(me, 'users:update') && <button disabled={user.id === me.id} onClick={() => setModal({ kind: 'status', user })}>{user.status === 'active' ? 'Khóa' : 'Mở khóa'}</button>}
                    {can(me, 'users:delete') && <button className="danger" disabled={user.id === me.id} onClick={() => setModal({ kind: 'delete', user })}>Xóa</button>}
                  </div></td>
                </tr>)
              }
            </tbody>
          </table>
        </div>}
      <Pagination meta={value?.meta} page={page} setPage={setPage} limit={filters.limit} changeLimit={size => filter('limit', size)} />
    </section>
    {modal?.kind === 'form' && <UserForm user={modal.user} me={me} roles={roles} rolesReady={!rolesLoading && !rolesError} close={() => setModal(null)} saved={saved} missing={() => { reload(); setModal(null); }} notify={notify}/>}
    {modal?.kind === 'assign' && <AssignForm user={modal.user} me={me} roles={roles} close={() => setModal(null)} saved={saved} reload={reload} refreshProfile={refreshProfile}/>}
    {modal?.kind === 'status' && <Confirm title={modal.user.status === 'active' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'} message={modal.user.fullName + ' · ' + modal.user.email} onConfirm={() => mutate('status', modal.user)} close={() => setModal(null)}/>}
    {modal?.kind === 'delete' && <Confirm title="Xóa người dùng" message={'Tài khoản ' + modal.user.email + ' sẽ mất quyền đăng nhập.'} onConfirm={() => mutate('delete', modal.user)} close={() => setModal(null)} label="Xóa"/>}
  </>;
}

function Confirm({ title, message, onConfirm, close, label = 'Xác nhận' }) {
  const [busy, setBusy] = useState(false);
  return <Dialog title={title} close={() => !busy && close()}>
    <form onSubmit={async event => { event.preventDefault(); setBusy(true); await onConfirm(); }}>
      <p>{message}</p>
      <FormFooter close={() => !busy && close()} busy={busy} label={label}/>
    </form>
  </Dialog>;
}

function RoleChoices({ me, roles, selected, toggle, self }) {
  return <div className="choices">
    {roles.map(role => {
      const checked = selected.includes(role.id);
      const allowed = canAssign(me, role);
      return <label key={role.id}>
        <input type="checkbox" checked={checked} disabled={!allowed || (self && checked && self.includes(role.id))} onChange={() => toggle(role.id)}/>
        <span>{role.name}<small>{role.code} · {role.permissions.length} quyền{!allowed && ' · Vượt quyền của bạn'}</small></span>
      </label>;
    })}
  </div>;
}

const toggleValue = (items, value) => items.includes(value) ? items.filter(item => item !== value) : [...items, value];

function UserForm({ user, me, roles, rolesReady, close, saved, missing, notify }) {
  const [fields, setFields] = useState({ email: user?.email ?? '', fullName: user?.fullName ?? '', phone: user?.phone ?? '', password: '' });
  const [roleIds, setRoleIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = name => event => setFields(old => ({ ...old, [name]: event.target.value }));
  const offerRoles = !user && can(me, 'roles:assign') && can(me, 'roles:read');

  async function submit(event) {
    event.preventDefault();
    setError('');
    const payload = { email: fields.email.trim().toLowerCase(), fullName: fields.fullName.trim(), phone: fields.phone.trim() || null };
    const invalid = {};
    if (!/^\S+@\S+\.\S+$/.test(payload.email)) invalid.email = 'Email không đúng định dạng.';
    if (payload.fullName.length < 2 || payload.fullName.length > 100) invalid.fullName = 'Họ tên phải dài từ 2 đến 100 ký tự.';
    if (payload.phone && !/^\+[1-9]\d{7,14}$/.test(payload.phone)) invalid.phone = 'Số điện thoại phải có dạng +84912345678.';
    if (!user && (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(fields.password) || new TextEncoder().encode(fields.password).length > 72)) invalid.password = 'Cần ít nhất 8 ký tự, chữ hoa, số và ký tự đặc biệt, tối đa 72 byte.';
    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setBusy(true);
    try {
      if (user) {
        const patch = Object.fromEntries(Object.entries(payload).filter(([key, value]) => value !== user[key]));
        if (Object.keys(patch).length) await api.patch('/users/' + user.id, patch);
      } else {
        payload.password = fields.password;
        if (roleIds.length) payload.roleIds = roleIds;
        await api.post('/users', payload);
      }
      await saved(user ? 'Đã lưu người dùng.' : 'Đã thêm người dùng.');
    } catch (err) {
      const details = fieldErrors(err);
      setErrors(details);
      if (!Object.keys(details).length) setError(errorText(err));
      if (err.response?.status === 404) { notify(errorText(err), true); missing(); }
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={user ? 'Sửa người dùng' : 'Thêm người dùng'} close={() => !busy && close()}>
    <form onSubmit={submit} noValidate>
      <Field label="Email *" error={errors.email}><input type="email" value={fields.email} onChange={change('email')}/></Field>
      <Field label="Họ tên *" error={errors.fullName}><input value={fields.fullName} onChange={change('fullName')}/></Field>
      <Field label="Số điện thoại" error={errors.phone}><input type="tel" value={fields.phone} placeholder="+84912345678" onChange={change('phone')}/></Field>
      {!user && <Field label="Mật khẩu *" error={errors.password}><input type="password" autoComplete="new-password" value={fields.password} onChange={change('password')}/></Field>}
      {offerRoles && <fieldset><legend>Vai trò</legend>
        {rolesReady ? <RoleChoices me={me} roles={roles} selected={roleIds} toggle={id => setRoleIds(items => toggleValue(items, id))}/> :
          <p className="muted">Danh sách vai trò chưa sẵn sàng. Tài khoản sẽ nhận vai trò Thành viên.</p>}
        {errors.roleIds && <p className="error">{errors.roleIds}</p>}
      </fieldset>}
      {error && <p className="banner error" role="alert">{error}</p>}
      <FormFooter close={() => !busy && close()} busy={busy}/>
    </form>
  </Dialog>;
}

function AssignForm({ user, me, roles, close, saved, reload, refreshProfile }) {
  const [initial, setInitial] = useState(null);
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const url = '/users/' + user.id + '/roles';
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get(url, { signal: controller.signal });
        if (!controller.signal.aborted) {
          const ids = data.data.map(role => role.id);
          setInitial(ids);
          setSelected(ids);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrors([errorText(err)]);
          if (err.response?.status === 404) reload();
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [url]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const additions = selected.filter(id => !initial.includes(id));
      const removals = initial.filter(id => !selected.includes(id));
      const changes = [...additions.map(id => [id, 'put']), ...removals.map(id => [id, 'delete'])];
      const results = await Promise.allSettled(changes.map(([id, method]) => api[method](url + '/' + id)));
      const failures = results.flatMap((result, index) => {
        const [id, method] = changes[index];
        return result.status === 'rejected'
          ? [(method === 'put' ? 'Gán ' : 'Gỡ ') + (roles.find(role => role.id === id)?.name ?? id) + ' — ' + errorText(result.reason)]
          : [];
      });
      if (failures.length) {
        const confirmed = new Set(initial);
        results.forEach((result, index) => {
          if (result.status !== 'fulfilled') return;
          const [id, method] = changes[index];
          if (method === 'put') confirmed.add(id);
          else confirmed.delete(id);
        });
        setInitial([...confirmed]);
        setErrors(failures);
        reload();
        await refreshProfile();
      } else {
        await saved('Đã lưu vai trò.');
      }
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={'Vai trò của ' + user.fullName} close={() => !busy && close()}>
    {initial && <form onSubmit={submit}>
      <RoleChoices me={me} roles={roles} selected={selected} self={user.id === me.id ? initial : null} toggle={id => setSelected(items => toggleValue(items, id))}/>
      {!!errors.length && <ul className="error" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
      <FormFooter close={() => !busy && close()} busy={busy}/>
    </form>}
    {!initial && <p className={errors.length ? 'error' : 'muted'}>{errors[0] ?? 'Đang tải vai trò…'}</p>}
  </Dialog>;
}


function RolesPage({ me, notify, refreshProfile }) {
  const { draft, query, setDraft } = useDebouncedSearch();
  const [paging, setPaging] = useState({ query: '', page: 1 });
  const page = paging.query === query ? paging.page : 1;
  const setPage = page => setPaging({ query, page });
  const [limit, setLimit] = useState(10);
  const [revision, setRevision] = useState(0);
  const [modal, setModal] = useState(null);
  const { value, loading, error } = useListing('/roles', { q: query || undefined, page, limit }, revision, notify);
  const reload = () => setRevision(value => value + 1);
  async function remove() {
    try {
      await api.delete('/roles/' + modal.role.id);
      notify('Đã xóa vai trò.');
    } catch (err) {
      notify(errorText(err), true);
    } finally {
      reload();
      setModal(null);
    }
  }
  async function saved(message) {
    reload();
    setModal(null);
    notify(message);
    await refreshProfile();
  }

  return <>
    <div className="page-heading">
      <h1>Vai trò</h1>
      {can(me, 'roles:create') && <button className="primary" onClick={() => setModal({ kind: 'form' })}>+ Thêm vai trò</button>}
    </div>
    <section className="panel">
      <div className="toolbar">
        <input type="search" aria-label="Tìm vai trò" placeholder="Tìm theo tên hoặc mã vai trò" maxLength={200} value={draft} onChange={event => setDraft(event.target.value)}/>
      </div>
      {error ? <p className="empty error" role="alert">{error} <button onClick={reload}>Thử lại</button></p> :
        <div className="table-scroll" tabIndex={0} aria-label="Bảng vai trò">
          <table>
            <thead><tr><th>Mã vai trò</th><th>Tên</th><th>Quyền</th><th>Người dùng</th><th>Loại</th><th>Thao tác</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="6" className="empty">Đang tải vai trò…</td></tr> :
                !value?.data.length ? <tr><td colSpan="6" className="empty">Không tìm thấy vai trò.</td></tr> :
                value.data.map(role => <tr key={role.id}>
                  <td><code>{role.code}</code></td>
                  <td><strong>{role.name}</strong>{role.description && <small className="block muted">{role.description}</small>}</td>
                  <td>{role.permissions.length} quyền
                    {role.permissions.length > 0 && <details><summary>Xem danh sách</summary><div className="tags">{role.permissions.map(code => <code key={code} className="tag">{code}</code>)}</div></details>}
                  </td>
                  <td>{role.userCount}</td>
                  <td><span className="tag">{role.isSystem ? 'Hệ thống' : 'Tùy chỉnh'}</span></td>
                  <td><div className="actions">
                    {can(me, 'roles:update') && <button onClick={() => setModal({ kind: 'form', role })}>Sửa</button>}
                    {can(me, 'roles:delete') && !role.isSystem && <button className="danger" onClick={() => setModal({ kind: 'delete', role })}>Xóa</button>}
                  </div></td>
                </tr>)
              }
            </tbody>
          </table>
        </div>}
      <Pagination meta={value?.meta} page={page} setPage={setPage} limit={limit} changeLimit={size => { setLimit(size); setPage(1); }}/>
    </section>
    {modal?.kind === 'form' && <RoleForm me={me} role={modal.role} close={() => setModal(null)} saved={saved} missing={() => { reload(); setModal(null); }} reload={reload} notify={notify}/>}
    {modal?.kind === 'delete' && <Confirm title="Xóa vai trò" message={'Bạn muốn xóa vai trò ' + modal.role.name + '?'} close={() => setModal(null)} onConfirm={remove} label="Xóa"/>}
  </>;
}

function RoleForm({ me, role, close, saved, missing, reload, notify }) {
  const [fields, setFields] = useState({ code: role?.code ?? '', name: role?.name ?? '', description: role?.description ?? '' });
  const [selected, setSelected] = useState(role?.permissions ?? []);
  const [baseline, setBaseline] = useState(role);
  const [catalog, setCatalog] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [fieldsError, setFieldsError] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mayRead = can(me, 'permissions:read');
  const change = name => event => setFields(old => ({ ...old, [name]: event.target.value }));

  useEffect(() => {
    if (!mayRead) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get('/permissions', { signal: controller.signal });
        if (!controller.signal.aborted) setCatalog(data.data);
      } catch (err) {
        if (!controller.signal.aborted) setCatalogError(errorText(err));
      }
    }
    void load();
    return () => controller.abort();
  }, [mayRead]);

  async function submit(event) {
    event.preventDefault();
    const payload = { code: fields.code.trim(), name: fields.name.trim(), description: fields.description.trim() };
    const invalid = {};
    if (!role && !/^[a-z][a-z0-9-]{2,49}$/.test(payload.code)) invalid.code = 'Dùng 3–50 ký tự thường, số hoặc dấu gạch ngang. Bắt đầu bằng chữ.';
    if (payload.name.length < 2 || payload.name.length > 100) invalid.name = 'Tên phải dài từ 2 đến 100 ký tự.';
    setFieldsError(invalid);
    setError('');
    if (Object.keys(invalid).length) return;
    setBusy(true);
    try {
      if (!role) {
        await api.post('/roles', { ...payload, permissions: selected });
      } else {
        const url = '/roles/' + role.id;
        const patch = Object.fromEntries(['name', 'description'].filter(key => payload[key] !== baseline[key]).map(key => [key, payload[key]]));
        if (Object.keys(patch).length) {
          const { data } = await api.patch(url, patch);
          setBaseline(data);
          reload();
        }
        if (!role.isSystem && (selected.length !== baseline.permissions.length || selected.some(code => !baseline.permissions.includes(code)))) {
          await api.put(url + '/permissions', { permissions: selected });
        }
      }
      await saved(role ? 'Đã lưu vai trò.' : 'Đã thêm vai trò.');
    } catch (err) {
      if (err.response?.data?.error?.code === 'ROLE_CODE_EXISTS') setFieldsError({ code: errorText(err) });
      else {
        const details = fieldErrors(err);
        setFieldsError(details);
        if (!Object.keys(details).some(field => ['name', 'code', 'description'].includes(field))) setError(errorText(err));
      }
      if (err.response?.status === 404) { notify(errorText(err), true); missing(); }
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={role ? 'Sửa vai trò' : 'Thêm vai trò'} close={() => !busy && close()}>
    <form noValidate onSubmit={submit}>
      {!role && <Field label="Mã vai trò *" error={fieldsError.code}><input value={fields.code} onChange={change('code')}/></Field>}
      <Field label="Tên vai trò *" error={fieldsError.name}><input value={fields.name} onChange={change('name')}/></Field>
      <Field label="Mô tả" error={fieldsError.description}><textarea rows="2" value={fields.description} onChange={change('description')}/></Field>
      {!mayRead && <p className="muted">Bạn chưa có quyền xem danh mục quyền.</p>}
      {role?.isSystem && <p className="muted">Bộ quyền của vai trò hệ thống được bảo vệ.</p>}
      {mayRead && !catalog.length && !catalogError && <p className="muted">Đang tải danh mục quyền…</p>}
      <div className="permission-groups">
        {Object.entries(Object.groupBy(catalog, permission => permission.resource)).map(([resource, permissions]) => <fieldset key={resource}>
          <legend>{groupName[resource] ?? resource}</legend>
          <div className="choices">
            {permissions.map(permission => <label key={permission.code}>
              <input type="checkbox" disabled={role?.isSystem || !can(me, permission.code)} checked={selected.includes(permission.code)}
                onChange={() => setSelected(ids => toggleValue(ids, permission.code))}/>
              <span><code>{permission.code}</code><small>{permission.description}</small></span>
            </label>)}
          </div>
        </fieldset>)}
      </div>
      {(error || catalogError) && <p className="banner error" role="alert">{error || catalogError}</p>}
      <FormFooter close={() => !busy && close()} busy={busy}/>
    </form>
  </Dialog>;
}

function Profile({ me }) {
  return <>
    <div className="page-heading">
      <h1>Hồ sơ của tôi</h1>
    </div>
    <section className="panel profile">
      <div className="profile-name"><span className="avatar">{initials(me.fullName)}</span><h2>{me.fullName}</h2></div>
      <dl>
        <dt>Email</dt><dd>{me.email}</dd>
        <dt>Số điện thoại</dt><dd>{me.phone ?? 'Chưa cập nhật'}</dd>
        <dt>Vai trò</dt><dd><Tags roles={me.roles}/></dd>
      </dl>
      <h3>Quyền hiệu lực</h3>
      {me.permissions.length ? <div className="tags">{me.permissions.map(code => <code className="tag" key={code}>{code}</code>)}</div> :
        <p className="muted">Tài khoản chưa được cấp quyền quản trị.</p>}
    </section>
  </>;
}

function App() {
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState('');
  const [loading, setLoading] = useState(!!sessionStorage.getItem(TOKEN));
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState(null);
  const [sessionError, setSessionError] = useState('');
  const timer = useRef();
  const profileRequest = useRef(null);

  function notify(message, isError = false) {
    clearTimeout(timer.current);
    setToast({ message, isError });
    timer.current = setTimeout(() => setToast(null), 4000);
  }

  function logout(message = '') {
    profileRequest.current?.abort();
    sessionStorage.removeItem(TOKEN);
    setMe(null);
    setTab('');
    setNotice(message);
    setToast(null);
    setSessionError('');
    setLoading(false);
  }

  async function refreshProfile() {
    const token = sessionStorage.getItem(TOKEN);
    if (!token) return;
    profileRequest.current?.abort();
    const request = new AbortController();
    profileRequest.current = request;
    const isCurrent = () => !request.signal.aborted && sessionStorage.getItem(TOKEN) === token;
    setSessionError('');
    try {
      const { data } = await api.get('/me', { signal: request.signal });
      if (isCurrent()) setMe(data);
    } catch (err) {
      if (!isCurrent()) return;
      if (err.response?.status === 403) logout(errorText(err));
      else if (err.response?.status !== 401) {
        setSessionError(errorText(err));
        notify(errorText(err), true);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }

  useEffect(() => {
    const expired = () => logout('Phiên đăng nhập đã hết hạn.');
    window.addEventListener('rbac:expired', expired);
    window.addEventListener('rbac:refresh', refreshProfile);
    void refreshProfile();
    return () => {
      window.removeEventListener('rbac:expired', expired);
      window.removeEventListener('rbac:refresh', refreshProfile);
      profileRequest.current?.abort();
      clearTimeout(timer.current);
    };
  }, []);

  async function login(email, password) {
    const { data } = await api.post('/auth/tokens', { grantType: 'password', email, password });
    sessionStorage.setItem(TOKEN, data.accessToken);
    try {
      const profile = await api.get('/me');
      setMe(profile.data);
      setNotice('');
    } catch (err) {
      sessionStorage.removeItem(TOKEN);
      throw err;
    }
  }

  if (loading) return <main className="session-state" role="status">Đang xác thực phiên đăng nhập…</main>;
  if (!me && sessionError) return <main className="session-state">
    <p role="alert">{sessionError}</p><button onClick={refreshProfile}>Thử lại</button>
    <button onClick={() => logout()}>Về trang đăng nhập</button>
  </main>;
  if (!me) return <Login onLogin={login} notice={notice}/>;

  const tabs = [
    ['users', 'Người dùng', can(me, 'users:read')],
    ['roles', 'Vai trò', can(me, 'roles:read')],
    ['profile', 'Hồ sơ của tôi', true],
  ].filter(([, , visible]) => visible);
  const current = tabs.some(([key]) => key === tab) ? tab : tabs[0][0];

  return <>
    <header className="main-header">
      <div className="header-inner">
        <div className="brand">Quản lý người dùng và phân quyền</div>
        <div className="identity">
          <span className="avatar" aria-hidden="true">{initials(me.fullName)}</span>
          <div><strong>{me.fullName}</strong><small>{me.email}</small><small>{me.roles.map(role => role.name).join(', ') || 'Chưa có vai trò'}</small></div>
          <button onClick={() => logout()}>Đăng xuất</button>
        </div>
      </div>
    </header>
    <nav aria-label="Chức năng" className="navigation"><div>
      {tabs.map(([key, title]) => <button key={key} className={current === key ? 'current' : ''} aria-current={current === key ? 'page' : undefined} onClick={() => setTab(key)}>{title}</button>)}
    </div></nav>
    <main className="workspace">
      {current === 'users' && <UsersPage me={me} notify={notify} refreshProfile={refreshProfile}/>}
      {current === 'roles' && <RolesPage me={me} notify={notify} refreshProfile={refreshProfile}/>}
      {current === 'profile' && <Profile me={me}/>}
    </main>
    {toast && <div role={toast.isError ? 'alert' : 'status'} className={'toast ' + (toast.isError ? 'toast-error' : '')}>{toast.message}</div>}
  </>;
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);

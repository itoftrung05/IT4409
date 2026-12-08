const { useEffect, useRef, useState } = React;
const TOKEN = "rbac.accessToken";
const apiBase = location.hostname === "trung-it4409.id.vn" ? document.querySelector('meta[name="pages-api-base"]').content : document.querySelector('meta[name="api-base"]').content;
const api = axios.create({
  baseURL: apiBase,
  timeout: 1e4
});
api.interceptors.request.use((config) => {
  if (config.url !== "/auth/tokens") {
    const token = sessionStorage.getItem(TOKEN);
    config.rbacToken = token;
    if (token) config.headers.Authorization = "Bearer " + token;
  }
  return config;
});
api.interceptors.response.use((response) => response, (error) => {
  if (error.config && error.config.url !== "/auth/tokens" && error.config.rbacToken === sessionStorage.getItem(TOKEN)) {
    if (error.response?.status === 401) {
      sessionStorage.removeItem(TOKEN);
      window.dispatchEvent(new Event("rbac:expired"));
    }
    if (error.response?.status === 403 && error.config?.url !== "/me") {
      window.dispatchEvent(new Event("rbac:refresh"));
    }
  }
  throw error;
});
function errorText(error) {
  return error.response?.data?.error?.message ?? "Kh\xF4ng k\u1EBFt n\u1ED1i \u0111\u01B0\u1EE3c m\xE1y ch\u1EE7. Vui l\xF2ng th\u1EED l\u1EA1i.";
}
function fieldErrors(error) {
  const details = error.response?.data?.error?.details ?? [];
  if (error.response?.data?.error?.code === "EMAIL_ALREADY_EXISTS") return { email: errorText(error) };
  return Object.fromEntries(details.map(({ field, message }) => [field, message]));
}
const can = (me, permission) => me.permissions.includes(permission);
const canAssign = (me, role) => role.permissions.every((permission) => can(me, permission));
const statusText = { active: "Ho\u1EA1t \u0111\u1ED9ng", locked: "\u0110\xE3 kh\xF3a" };
const groupName = { users: "Ng\u01B0\u1EDDi d\xF9ng", roles: "Vai tr\xF2", permissions: "Quy\u1EC1n" };
function initials(name) {
  return name.trim().split(/\s+/).slice(-2).map((word) => word[0]?.toUpperCase()).join("");
}
function Tags({ roles }) {
  return roles.length ? /* @__PURE__ */ React.createElement("div", { className: "tags" }, roles.map((role) => /* @__PURE__ */ React.createElement("span", { className: "tag", key: role.id }, role.name))) : /* @__PURE__ */ React.createElement("span", { className: "muted" }, "Ch\u01B0a g\xE1n");
}
function Field({ label, error, children }) {
  const id = React.useId();
  return /* @__PURE__ */ React.createElement("label", { className: "field" }, /* @__PURE__ */ React.createElement("span", null, label), React.cloneElement(children, { "aria-invalid": !!error, "aria-describedby": error ? id : void 0 }), error && /* @__PURE__ */ React.createElement("small", { id, className: "error" }, error));
}
function Dialog({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return /* @__PURE__ */ React.createElement("dialog", { ref: dialog, onCancel: (event) => {
    event.preventDefault();
    close();
  }, "aria-labelledby": "dialog-title" }, /* @__PURE__ */ React.createElement("div", { className: "dialog-header" }, /* @__PURE__ */ React.createElement("h2", { id: "dialog-title" }, title), /* @__PURE__ */ React.createElement("button", { className: "ghost close", onClick: close, type: "button", "aria-label": "\u0110\xF3ng" }, "\xD7")), children);
}
function FormFooter({ close, busy, label = "L\u01B0u" }) {
  return /* @__PURE__ */ React.createElement("footer", { className: "dialog-footer" }, /* @__PURE__ */ React.createElement("button", { className: "ghost", type: "button", onClick: close }, "H\u1EE7y"), /* @__PURE__ */ React.createElement("button", { className: "primary", disabled: busy }, busy ? "\u0110ang l\u01B0u\u2026" : label));
}
function Login({ onLogin, notice }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!apiBase) {
      setError("API ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh cho b\u1EA3n GitHub Pages.");
      return;
    }
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await onLogin(data.get("email").trim().toLowerCase(), data.get("password"));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ React.createElement("main", { className: "login-shell" }, /* @__PURE__ */ React.createElement("section", { className: "login-form" }, /* @__PURE__ */ React.createElement("h1", null, "Qu\u1EA3n l\xFD ng\u01B0\u1EDDi d\xF9ng v\xE0 ph\xE2n quy\u1EC1n"), /* @__PURE__ */ React.createElement("h2", null, "\u0110\u0103ng nh\u1EADp"), /* @__PURE__ */ React.createElement("form", { onSubmit: submit }, /* @__PURE__ */ React.createElement(Field, { label: "Email" }, /* @__PURE__ */ React.createElement("input", { name: "email", type: "email", autoComplete: "username", placeholder: "ten@example.com", required: true })), /* @__PURE__ */ React.createElement(Field, { label: "M\u1EADt kh\u1EA9u" }, /* @__PURE__ */ React.createElement("input", { name: "password", type: "password", autoComplete: "current-password", placeholder: "Nh\u1EADp m\u1EADt kh\u1EA9u", required: true })), (error || notice) && /* @__PURE__ */ React.createElement("p", { role: "alert", className: "banner error" }, error || notice), /* @__PURE__ */ React.createElement("button", { className: "primary", disabled: busy }, busy ? "\u0110ang \u0111\u0103ng nh\u1EADp\u2026" : "\u0110\u0103ng nh\u1EADp"))));
}
const loadingList = { value: null, loading: true, error: "" };
function useListing(path, params, revision, notify) {
  const key = JSON.stringify(params);
  const requestKey = JSON.stringify([path, key, revision]);
  const [state, setState] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get(path, { params: JSON.parse(key), signal: controller.signal });
        if (!controller.signal.aborted) setState({ requestKey, value: data, loading: false, error: "" });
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
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timeout = setTimeout(() => {
      const value = draft.trim();
      setQuery(value.length >= 2 ? value : "");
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
  return /* @__PURE__ */ React.createElement("footer", { className: "pagination" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("label", null, "D\xF2ng m\u1ED7i trang ", /* @__PURE__ */ React.createElement("select", { "aria-label": "D\xF2ng m\u1ED7i trang", value: limit, onChange: (event) => changeLimit(Number(event.target.value)) }, [5, 10, 20].map((size) => /* @__PURE__ */ React.createElement("option", { key: size }, size)))), /* @__PURE__ */ React.createElement("span", { className: "muted" }, "T\u1ED5ng ", meta?.totalItems ?? 0)), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("button", { disabled: page <= 1, "aria-label": "Trang tr\u01B0\u1EDBc", onClick: () => setPage(page - 1) }, "\u2039"), /* @__PURE__ */ React.createElement("span", null, "Trang ", meta ? Math.min(page, max) + "/" + max : page), /* @__PURE__ */ React.createElement("button", { disabled: page >= max, "aria-label": "Trang sau", onClick: () => setPage(page + 1) }, "\u203A")));
}
async function allRoles() {
  const { data: first } = await api.get("/roles", { params: { limit: 100 } });
  const requests = Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) => api.get("/roles", { params: { limit: 100, page: index + 2 } }));
  const later = await Promise.all(requests);
  return [...first.data, ...later.flatMap((response) => response.data.data)];
}
function UsersPage({ me, notify, refreshProfile }) {
  const { draft, query, setDraft } = useDebouncedSearch();
  const [filters, setFilters] = useState({ status: "", roleId: "", sort: "-createdAt", limit: 10 });
  const [paging, setPaging] = useState({ query: "", page: 1 });
  const page = paging.query === query ? paging.page : 1;
  const setPage = (page2) => setPaging({ query, page: page2 });
  const [revision, setRevision] = useState(0);
  const [roles, setRoles] = useState([]);
  const [modal, setModal] = useState(null);
  const [rolesError, setRolesError] = useState("");
  const [rolesLoading, setRolesLoading] = useState(true);
  const { value, loading, error } = useListing("/users", {
    q: query || void 0,
    status: filters.status || void 0,
    roleId: filters.roleId || void 0,
    sort: filters.sort,
    page,
    limit: filters.limit
  }, revision, notify);
  useEffect(() => {
    if (!can(me, "roles:read")) return;
    let canceled = false;
    async function load() {
      setRolesLoading(true);
      setRolesError("");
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
    return () => {
      canceled = true;
    };
  }, [me.permissions.join(","), revision]);
  const reload = () => setRevision((value2) => value2 + 1);
  function filter(name, value2) {
    setFilters((current) => ({ ...current, [name]: value2 }));
    setPage(1);
  }
  async function mutate(kind, user) {
    try {
      if (kind === "delete") await api.delete("/users/" + user.id);
      else await api.patch("/users/" + user.id, { status: user.status === "active" ? "locked" : "active" });
      notify(kind === "delete" ? "\u0110\xE3 x\xF3a ng\u01B0\u1EDDi d\xF9ng." : "\u0110\xE3 c\u1EADp nh\u1EADt tr\u1EA1ng th\xE1i.");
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
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-heading" }, /* @__PURE__ */ React.createElement("h1", null, "Ng\u01B0\u1EDDi d\xF9ng"), can(me, "users:create") && /* @__PURE__ */ React.createElement("button", { className: "primary", onClick: () => setModal({ kind: "form" }) }, "+ Th\xEAm ng\u01B0\u1EDDi d\xF9ng")), /* @__PURE__ */ React.createElement("section", { className: "panel" }, /* @__PURE__ */ React.createElement("div", { className: "toolbar" }, /* @__PURE__ */ React.createElement("input", { type: "search", "aria-label": "T\xECm ng\u01B0\u1EDDi d\xF9ng", placeholder: "T\xECm theo h\u1ECD t\xEAn ho\u1EB7c email", maxLength: 200, value: draft, onChange: (event) => setDraft(event.target.value) }), /* @__PURE__ */ React.createElement("select", { "aria-label": "Tr\u1EA1ng th\xE1i", value: filters.status, onChange: (event) => filter("status", event.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "" }, "M\u1ECDi tr\u1EA1ng th\xE1i"), /* @__PURE__ */ React.createElement("option", { value: "active" }, "Ho\u1EA1t \u0111\u1ED9ng"), /* @__PURE__ */ React.createElement("option", { value: "locked" }, "\u0110\xE3 kh\xF3a")), can(me, "roles:read") && /* @__PURE__ */ React.createElement("select", { "aria-label": "L\u1ECDc vai tr\xF2", value: filters.roleId, onChange: (event) => filter("roleId", event.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "" }, "M\u1ECDi vai tr\xF2"), roles.map((role) => /* @__PURE__ */ React.createElement("option", { key: role.id, value: role.id }, role.name))), /* @__PURE__ */ React.createElement("select", { "aria-label": "S\u1EAFp x\u1EBFp ng\u01B0\u1EDDi d\xF9ng", value: filters.sort, onChange: (event) => filter("sort", event.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "-createdAt" }, "M\u1EDBi nh\u1EA5t"), /* @__PURE__ */ React.createElement("option", { value: "fullName" }, "Theo h\u1ECD t\xEAn"), /* @__PURE__ */ React.createElement("option", { value: "email" }, "Theo email"), /* @__PURE__ */ React.createElement("option", { value: "-lastLoginAt" }, "\u0110\u0103ng nh\u1EADp g\u1EA7n \u0111\xE2y"))), rolesError && /* @__PURE__ */ React.createElement("p", { className: "banner error", role: "alert" }, rolesError), error ? /* @__PURE__ */ React.createElement("p", { className: "empty error", role: "alert" }, error, " ", /* @__PURE__ */ React.createElement("button", { onClick: reload }, "Th\u1EED l\u1EA1i")) : /* @__PURE__ */ React.createElement("div", { className: "table-scroll", tabIndex: 0, "aria-label": "B\u1EA3ng ng\u01B0\u1EDDi d\xF9ng" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "STT"), /* @__PURE__ */ React.createElement("th", null, "H\u1ECD t\xEAn"), /* @__PURE__ */ React.createElement("th", null, "Email"), /* @__PURE__ */ React.createElement("th", null, "Vai tr\xF2"), /* @__PURE__ */ React.createElement("th", null, "Tr\u1EA1ng th\xE1i"), /* @__PURE__ */ React.createElement("th", null, "Thao t\xE1c"))), /* @__PURE__ */ React.createElement("tbody", null, loading ? /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: "6", className: "empty" }, "\u0110ang t\u1EA3i ng\u01B0\u1EDDi d\xF9ng\u2026")) : !value?.data.length ? /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: "6", className: "empty" }, "Kh\xF4ng t\xECm th\u1EA5y ng\u01B0\u1EDDi d\xF9ng.")) : value.data.map((user, index) => /* @__PURE__ */ React.createElement("tr", { key: user.id }, /* @__PURE__ */ React.createElement("td", { className: "muted" }, (page - 1) * filters.limit + index + 1), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("strong", null, user.fullName), user.id === me.id && /* @__PURE__ */ React.createElement("small", { className: "muted" }, " (b\u1EA1n)")), /* @__PURE__ */ React.createElement("td", { className: "email" }, user.email), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Tags, { roles: user.roles })), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("span", { className: "status " + user.status }, statusText[user.status])), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("div", { className: "actions" }, can(me, "users:update") && /* @__PURE__ */ React.createElement("button", { onClick: () => setModal({ kind: "form", user }) }, "S\u1EEDa"), can(me, "roles:read") && can(me, "roles:assign") && /* @__PURE__ */ React.createElement("button", { disabled: rolesLoading || !!rolesError, onClick: () => setModal({ kind: "assign", user }) }, "Vai tr\xF2"), can(me, "users:update") && /* @__PURE__ */ React.createElement("button", { disabled: user.id === me.id, onClick: () => setModal({ kind: "status", user }) }, user.status === "active" ? "Kh\xF3a" : "M\u1EDF kh\xF3a"), can(me, "users:delete") && /* @__PURE__ */ React.createElement("button", { className: "danger", disabled: user.id === me.id, onClick: () => setModal({ kind: "delete", user }) }, "X\xF3a")))))))), /* @__PURE__ */ React.createElement(Pagination, { meta: value?.meta, page, setPage, limit: filters.limit, changeLimit: (size) => filter("limit", size) })), modal?.kind === "form" && /* @__PURE__ */ React.createElement(UserForm, { user: modal.user, me, roles, rolesReady: !rolesLoading && !rolesError, close: () => setModal(null), saved, missing: () => {
    reload();
    setModal(null);
  }, notify }), modal?.kind === "assign" && /* @__PURE__ */ React.createElement(AssignForm, { user: modal.user, me, roles, close: () => setModal(null), saved, reload, refreshProfile }), modal?.kind === "status" && /* @__PURE__ */ React.createElement(Confirm, { title: modal.user.status === "active" ? "Kh\xF3a t\xE0i kho\u1EA3n" : "M\u1EDF kh\xF3a t\xE0i kho\u1EA3n", message: modal.user.fullName + " \xB7 " + modal.user.email, onConfirm: () => mutate("status", modal.user), close: () => setModal(null) }), modal?.kind === "delete" && /* @__PURE__ */ React.createElement(Confirm, { title: "X\xF3a ng\u01B0\u1EDDi d\xF9ng", message: "T\xE0i kho\u1EA3n " + modal.user.email + " s\u1EBD m\u1EA5t quy\u1EC1n \u0111\u0103ng nh\u1EADp.", onConfirm: () => mutate("delete", modal.user), close: () => setModal(null), label: "X\xF3a" }));
}
function Confirm({ title, message, onConfirm, close, label = "X\xE1c nh\u1EADn" }) {
  const [busy, setBusy] = useState(false);
  return /* @__PURE__ */ React.createElement(Dialog, { title, close: () => !busy && close() }, /* @__PURE__ */ React.createElement("form", { onSubmit: async (event) => {
    event.preventDefault();
    setBusy(true);
    await onConfirm();
  } }, /* @__PURE__ */ React.createElement("p", null, message), /* @__PURE__ */ React.createElement(FormFooter, { close: () => !busy && close(), busy, label })));
}
function RoleChoices({ me, roles, selected, toggle, self }) {
  return /* @__PURE__ */ React.createElement("div", { className: "choices" }, roles.map((role) => {
    const checked = selected.includes(role.id);
    const allowed = canAssign(me, role);
    return /* @__PURE__ */ React.createElement("label", { key: role.id }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked, disabled: !allowed || self && checked && self.includes(role.id), onChange: () => toggle(role.id) }), /* @__PURE__ */ React.createElement("span", null, role.name, /* @__PURE__ */ React.createElement("small", null, role.code, " \xB7 ", role.permissions.length, " quy\u1EC1n", !allowed && " \xB7 V\u01B0\u1EE3t quy\u1EC1n c\u1EE7a b\u1EA1n")));
  }));
}
const toggleValue = (items, value) => items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
function UserForm({ user, me, roles, rolesReady, close, saved, missing, notify }) {
  const [fields, setFields] = useState({ email: user?.email ?? "", fullName: user?.fullName ?? "", phone: user?.phone ?? "", password: "" });
  const [roleIds, setRoleIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (name) => (event) => setFields((old) => ({ ...old, [name]: event.target.value }));
  const offerRoles = !user && can(me, "roles:assign") && can(me, "roles:read");
  async function submit(event) {
    event.preventDefault();
    setError("");
    const payload = { email: fields.email.trim().toLowerCase(), fullName: fields.fullName.trim(), phone: fields.phone.trim() || null };
    const invalid = {};
    if (!/^\S+@\S+\.\S+$/.test(payload.email)) invalid.email = "Email kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng.";
    if (payload.fullName.length < 2 || payload.fullName.length > 100) invalid.fullName = "H\u1ECD t\xEAn ph\u1EA3i d\xE0i t\u1EEB 2 \u0111\u1EBFn 100 k\xFD t\u1EF1.";
    if (payload.phone && !/^\+[1-9]\d{7,14}$/.test(payload.phone)) invalid.phone = "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i ph\u1EA3i c\xF3 d\u1EA1ng +84912345678.";
    if (!user && (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(fields.password) || new TextEncoder().encode(fields.password).length > 72)) invalid.password = "C\u1EA7n \xEDt nh\u1EA5t 8 k\xFD t\u1EF1, ch\u1EEF hoa, s\u1ED1 v\xE0 k\xFD t\u1EF1 \u0111\u1EB7c bi\u1EC7t, t\u1ED1i \u0111a 72 byte.";
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    setBusy(true);
    try {
      if (user) {
        const patch = Object.fromEntries(Object.entries(payload).filter(([key, value]) => value !== user[key]));
        if (Object.keys(patch).length) await api.patch("/users/" + user.id, patch);
      } else {
        payload.password = fields.password;
        if (roleIds.length) payload.roleIds = roleIds;
        await api.post("/users", payload);
      }
      await saved(user ? "\u0110\xE3 l\u01B0u ng\u01B0\u1EDDi d\xF9ng." : "\u0110\xE3 th\xEAm ng\u01B0\u1EDDi d\xF9ng.");
    } catch (err) {
      const details = fieldErrors(err);
      setErrors(details);
      if (!Object.keys(details).length) setError(errorText(err));
      if (err.response?.status === 404) {
        notify(errorText(err), true);
        missing();
      }
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ React.createElement(Dialog, { title: user ? "S\u1EEDa ng\u01B0\u1EDDi d\xF9ng" : "Th\xEAm ng\u01B0\u1EDDi d\xF9ng", close: () => !busy && close() }, /* @__PURE__ */ React.createElement("form", { onSubmit: submit, noValidate: true }, /* @__PURE__ */ React.createElement(Field, { label: "Email *", error: errors.email }, /* @__PURE__ */ React.createElement("input", { type: "email", value: fields.email, onChange: change("email") })), /* @__PURE__ */ React.createElement(Field, { label: "H\u1ECD t\xEAn *", error: errors.fullName }, /* @__PURE__ */ React.createElement("input", { value: fields.fullName, onChange: change("fullName") })), /* @__PURE__ */ React.createElement(Field, { label: "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i", error: errors.phone }, /* @__PURE__ */ React.createElement("input", { type: "tel", value: fields.phone, placeholder: "+84912345678", onChange: change("phone") })), !user && /* @__PURE__ */ React.createElement(Field, { label: "M\u1EADt kh\u1EA9u *", error: errors.password }, /* @__PURE__ */ React.createElement("input", { type: "password", autoComplete: "new-password", value: fields.password, onChange: change("password") })), offerRoles && /* @__PURE__ */ React.createElement("fieldset", null, /* @__PURE__ */ React.createElement("legend", null, "Vai tr\xF2"), rolesReady ? /* @__PURE__ */ React.createElement(RoleChoices, { me, roles, selected: roleIds, toggle: (id) => setRoleIds((items) => toggleValue(items, id)) }) : /* @__PURE__ */ React.createElement("p", { className: "muted" }, "Danh s\xE1ch vai tr\xF2 ch\u01B0a s\u1EB5n s\xE0ng. T\xE0i kho\u1EA3n s\u1EBD nh\u1EADn vai tr\xF2 Th\xE0nh vi\xEAn."), errors.roleIds && /* @__PURE__ */ React.createElement("p", { className: "error" }, errors.roleIds)), error && /* @__PURE__ */ React.createElement("p", { className: "banner error", role: "alert" }, error), /* @__PURE__ */ React.createElement(FormFooter, { close: () => !busy && close(), busy })));
}
function AssignForm({ user, me, roles, close, saved, reload, refreshProfile }) {
  const [initial, setInitial] = useState(null);
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const url = "/users/" + user.id + "/roles";
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get(url, { signal: controller.signal });
        if (!controller.signal.aborted) {
          const ids = data.data.map((role) => role.id);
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
      const additions = selected.filter((id) => !initial.includes(id));
      const removals = initial.filter((id) => !selected.includes(id));
      const changes = [...additions.map((id) => [id, "put"]), ...removals.map((id) => [id, "delete"])];
      const results = await Promise.allSettled(changes.map(([id, method]) => api[method](url + "/" + id)));
      const failures = results.flatMap((result, index) => {
        const [id, method] = changes[index];
        return result.status === "rejected" ? [(method === "put" ? "G\xE1n " : "G\u1EE1 ") + (roles.find((role) => role.id === id)?.name ?? id) + " \u2014 " + errorText(result.reason)] : [];
      });
      if (failures.length) {
        const confirmed = new Set(initial);
        results.forEach((result, index) => {
          if (result.status !== "fulfilled") return;
          const [id, method] = changes[index];
          if (method === "put") confirmed.add(id);
          else confirmed.delete(id);
        });
        setInitial([...confirmed]);
        setErrors(failures);
        reload();
        await refreshProfile();
      } else {
        await saved("\u0110\xE3 l\u01B0u vai tr\xF2.");
      }
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ React.createElement(Dialog, { title: "Vai tr\xF2 c\u1EE7a " + user.fullName, close: () => !busy && close() }, initial && /* @__PURE__ */ React.createElement("form", { onSubmit: submit }, /* @__PURE__ */ React.createElement(RoleChoices, { me, roles, selected, self: user.id === me.id ? initial : null, toggle: (id) => setSelected((items) => toggleValue(items, id)) }), !!errors.length && /* @__PURE__ */ React.createElement("ul", { className: "error", role: "alert" }, errors.map((error) => /* @__PURE__ */ React.createElement("li", { key: error }, error))), /* @__PURE__ */ React.createElement(FormFooter, { close: () => !busy && close(), busy })), !initial && /* @__PURE__ */ React.createElement("p", { className: errors.length ? "error" : "muted" }, errors[0] ?? "\u0110ang t\u1EA3i vai tr\xF2\u2026"));
}
function RolesPage({ me, notify, refreshProfile }) {
  const { draft, query, setDraft } = useDebouncedSearch();
  const [paging, setPaging] = useState({ query: "", page: 1 });
  const page = paging.query === query ? paging.page : 1;
  const setPage = (page2) => setPaging({ query, page: page2 });
  const [limit, setLimit] = useState(10);
  const [revision, setRevision] = useState(0);
  const [modal, setModal] = useState(null);
  const { value, loading, error } = useListing("/roles", { q: query || void 0, page, limit }, revision, notify);
  const reload = () => setRevision((value2) => value2 + 1);
  async function remove() {
    try {
      await api.delete("/roles/" + modal.role.id);
      notify("\u0110\xE3 x\xF3a vai tr\xF2.");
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
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-heading" }, /* @__PURE__ */ React.createElement("h1", null, "Vai tr\xF2"), can(me, "roles:create") && /* @__PURE__ */ React.createElement("button", { className: "primary", onClick: () => setModal({ kind: "form" }) }, "+ Th\xEAm vai tr\xF2")), /* @__PURE__ */ React.createElement("section", { className: "panel" }, /* @__PURE__ */ React.createElement("div", { className: "toolbar" }, /* @__PURE__ */ React.createElement("input", { type: "search", "aria-label": "T\xECm vai tr\xF2", placeholder: "T\xECm theo t\xEAn ho\u1EB7c m\xE3 vai tr\xF2", maxLength: 200, value: draft, onChange: (event) => setDraft(event.target.value) })), error ? /* @__PURE__ */ React.createElement("p", { className: "empty error", role: "alert" }, error, " ", /* @__PURE__ */ React.createElement("button", { onClick: reload }, "Th\u1EED l\u1EA1i")) : /* @__PURE__ */ React.createElement("div", { className: "table-scroll", tabIndex: 0, "aria-label": "B\u1EA3ng vai tr\xF2" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "M\xE3 vai tr\xF2"), /* @__PURE__ */ React.createElement("th", null, "T\xEAn"), /* @__PURE__ */ React.createElement("th", null, "Quy\u1EC1n"), /* @__PURE__ */ React.createElement("th", null, "Ng\u01B0\u1EDDi d\xF9ng"), /* @__PURE__ */ React.createElement("th", null, "Lo\u1EA1i"), /* @__PURE__ */ React.createElement("th", null, "Thao t\xE1c"))), /* @__PURE__ */ React.createElement("tbody", null, loading ? /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: "6", className: "empty" }, "\u0110ang t\u1EA3i vai tr\xF2\u2026")) : !value?.data.length ? /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: "6", className: "empty" }, "Kh\xF4ng t\xECm th\u1EA5y vai tr\xF2.")) : value.data.map((role) => /* @__PURE__ */ React.createElement("tr", { key: role.id }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("code", null, role.code)), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("strong", null, role.name), role.description && /* @__PURE__ */ React.createElement("small", { className: "block muted" }, role.description)), /* @__PURE__ */ React.createElement("td", null, role.permissions.length, " quy\u1EC1n", role.permissions.length > 0 && /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, "Xem danh s\xE1ch"), /* @__PURE__ */ React.createElement("div", { className: "tags" }, role.permissions.map((code) => /* @__PURE__ */ React.createElement("code", { key: code, className: "tag" }, code))))), /* @__PURE__ */ React.createElement("td", null, role.userCount), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("span", { className: "tag" }, role.isSystem ? "H\u1EC7 th\u1ED1ng" : "T\xF9y ch\u1EC9nh")), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("div", { className: "actions" }, can(me, "roles:update") && /* @__PURE__ */ React.createElement("button", { onClick: () => setModal({ kind: "form", role }) }, "S\u1EEDa"), can(me, "roles:delete") && !role.isSystem && /* @__PURE__ */ React.createElement("button", { className: "danger", onClick: () => setModal({ kind: "delete", role }) }, "X\xF3a")))))))), /* @__PURE__ */ React.createElement(Pagination, { meta: value?.meta, page, setPage, limit, changeLimit: (size) => {
    setLimit(size);
    setPage(1);
  } })), modal?.kind === "form" && /* @__PURE__ */ React.createElement(RoleForm, { me, role: modal.role, close: () => setModal(null), saved, missing: () => {
    reload();
    setModal(null);
  }, reload, notify }), modal?.kind === "delete" && /* @__PURE__ */ React.createElement(Confirm, { title: "X\xF3a vai tr\xF2", message: "B\u1EA1n mu\u1ED1n x\xF3a vai tr\xF2 " + modal.role.name + "?", close: () => setModal(null), onConfirm: remove, label: "X\xF3a" }));
}
function RoleForm({ me, role, close, saved, missing, reload, notify }) {
  const [fields, setFields] = useState({ code: role?.code ?? "", name: role?.name ?? "", description: role?.description ?? "" });
  const [selected, setSelected] = useState(role?.permissions ?? []);
  const [baseline, setBaseline] = useState(role);
  const [catalog, setCatalog] = useState([]);
  const [catalogError, setCatalogError] = useState("");
  const [fieldsError, setFieldsError] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mayRead = can(me, "permissions:read");
  const change = (name) => (event) => setFields((old) => ({ ...old, [name]: event.target.value }));
  useEffect(() => {
    if (!mayRead) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get("/permissions", { signal: controller.signal });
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
    if (!role && !/^[a-z][a-z0-9-]{2,49}$/.test(payload.code)) invalid.code = "D\xF9ng 3\u201350 k\xFD t\u1EF1 th\u01B0\u1EDDng, s\u1ED1 ho\u1EB7c d\u1EA5u g\u1EA1ch ngang. B\u1EAFt \u0111\u1EA7u b\u1EB1ng ch\u1EEF.";
    if (payload.name.length < 2 || payload.name.length > 100) invalid.name = "T\xEAn ph\u1EA3i d\xE0i t\u1EEB 2 \u0111\u1EBFn 100 k\xFD t\u1EF1.";
    setFieldsError(invalid);
    setError("");
    if (Object.keys(invalid).length) return;
    setBusy(true);
    try {
      if (!role) {
        await api.post("/roles", { ...payload, permissions: selected });
      } else {
        const url = "/roles/" + role.id;
        const patch = Object.fromEntries(["name", "description"].filter((key) => payload[key] !== baseline[key]).map((key) => [key, payload[key]]));
        if (Object.keys(patch).length) {
          const { data } = await api.patch(url, patch);
          setBaseline(data);
          reload();
        }
        if (!role.isSystem && (selected.length !== baseline.permissions.length || selected.some((code) => !baseline.permissions.includes(code)))) {
          await api.put(url + "/permissions", { permissions: selected });
        }
      }
      await saved(role ? "\u0110\xE3 l\u01B0u vai tr\xF2." : "\u0110\xE3 th\xEAm vai tr\xF2.");
    } catch (err) {
      if (err.response?.data?.error?.code === "ROLE_CODE_EXISTS") setFieldsError({ code: errorText(err) });
      else {
        const details = fieldErrors(err);
        setFieldsError(details);
        if (!Object.keys(details).some((field) => ["name", "code", "description"].includes(field))) setError(errorText(err));
      }
      if (err.response?.status === 404) {
        notify(errorText(err), true);
        missing();
      }
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ React.createElement(Dialog, { title: role ? "S\u1EEDa vai tr\xF2" : "Th\xEAm vai tr\xF2", close: () => !busy && close() }, /* @__PURE__ */ React.createElement("form", { noValidate: true, onSubmit: submit }, !role && /* @__PURE__ */ React.createElement(Field, { label: "M\xE3 vai tr\xF2 *", error: fieldsError.code }, /* @__PURE__ */ React.createElement("input", { value: fields.code, onChange: change("code") })), /* @__PURE__ */ React.createElement(Field, { label: "T\xEAn vai tr\xF2 *", error: fieldsError.name }, /* @__PURE__ */ React.createElement("input", { value: fields.name, onChange: change("name") })), /* @__PURE__ */ React.createElement(Field, { label: "M\xF4 t\u1EA3", error: fieldsError.description }, /* @__PURE__ */ React.createElement("textarea", { rows: "2", value: fields.description, onChange: change("description") })), !mayRead && /* @__PURE__ */ React.createElement("p", { className: "muted" }, "B\u1EA1n ch\u01B0a c\xF3 quy\u1EC1n xem danh m\u1EE5c quy\u1EC1n."), role?.isSystem && /* @__PURE__ */ React.createElement("p", { className: "muted" }, "B\u1ED9 quy\u1EC1n c\u1EE7a vai tr\xF2 h\u1EC7 th\u1ED1ng \u0111\u01B0\u1EE3c b\u1EA3o v\u1EC7."), mayRead && !catalog.length && !catalogError && /* @__PURE__ */ React.createElement("p", { className: "muted" }, "\u0110ang t\u1EA3i danh m\u1EE5c quy\u1EC1n\u2026"), /* @__PURE__ */ React.createElement("div", { className: "permission-groups" }, Object.entries(Object.groupBy(catalog, (permission) => permission.resource)).map(([resource, permissions]) => /* @__PURE__ */ React.createElement("fieldset", { key: resource }, /* @__PURE__ */ React.createElement("legend", null, groupName[resource] ?? resource), /* @__PURE__ */ React.createElement("div", { className: "choices" }, permissions.map((permission) => /* @__PURE__ */ React.createElement("label", { key: permission.code }, /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "checkbox",
      disabled: role?.isSystem || !can(me, permission.code),
      checked: selected.includes(permission.code),
      onChange: () => setSelected((ids) => toggleValue(ids, permission.code))
    }
  ), /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement("code", null, permission.code), /* @__PURE__ */ React.createElement("small", null, permission.description)))))))), (error || catalogError) && /* @__PURE__ */ React.createElement("p", { className: "banner error", role: "alert" }, error || catalogError), /* @__PURE__ */ React.createElement(FormFooter, { close: () => !busy && close(), busy })));
}
function Profile({ me }) {
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "page-heading" }, /* @__PURE__ */ React.createElement("h1", null, "H\u1ED3 s\u01A1 c\u1EE7a t\xF4i")), /* @__PURE__ */ React.createElement("section", { className: "panel profile" }, /* @__PURE__ */ React.createElement("div", { className: "profile-name" }, /* @__PURE__ */ React.createElement("span", { className: "avatar" }, initials(me.fullName)), /* @__PURE__ */ React.createElement("h2", null, me.fullName)), /* @__PURE__ */ React.createElement("dl", null, /* @__PURE__ */ React.createElement("dt", null, "Email"), /* @__PURE__ */ React.createElement("dd", null, me.email), /* @__PURE__ */ React.createElement("dt", null, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i"), /* @__PURE__ */ React.createElement("dd", null, me.phone ?? "Ch\u01B0a c\u1EADp nh\u1EADt"), /* @__PURE__ */ React.createElement("dt", null, "Vai tr\xF2"), /* @__PURE__ */ React.createElement("dd", null, /* @__PURE__ */ React.createElement(Tags, { roles: me.roles }))), /* @__PURE__ */ React.createElement("h3", null, "Quy\u1EC1n hi\u1EC7u l\u1EF1c"), me.permissions.length ? /* @__PURE__ */ React.createElement("div", { className: "tags" }, me.permissions.map((code) => /* @__PURE__ */ React.createElement("code", { className: "tag", key: code }, code))) : /* @__PURE__ */ React.createElement("p", { className: "muted" }, "T\xE0i kho\u1EA3n ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5p quy\u1EC1n qu\u1EA3n tr\u1ECB.")));
}
function App() {
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState("");
  const [loading, setLoading] = useState(!!sessionStorage.getItem(TOKEN));
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState(null);
  const [sessionError, setSessionError] = useState("");
  const timer = useRef();
  const profileRequest = useRef(null);
  function notify(message, isError = false) {
    clearTimeout(timer.current);
    setToast({ message, isError });
    timer.current = setTimeout(() => setToast(null), 4e3);
  }
  function logout(message = "") {
    profileRequest.current?.abort();
    sessionStorage.removeItem(TOKEN);
    setMe(null);
    setTab("");
    setNotice(message);
    setToast(null);
    setSessionError("");
    setLoading(false);
  }
  async function refreshProfile() {
    const token = sessionStorage.getItem(TOKEN);
    if (!token) return;
    profileRequest.current?.abort();
    const request = new AbortController();
    profileRequest.current = request;
    const isCurrent = () => !request.signal.aborted && sessionStorage.getItem(TOKEN) === token;
    setSessionError("");
    try {
      const { data } = await api.get("/me", { signal: request.signal });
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
    const expired = () => logout("Phi\xEAn \u0111\u0103ng nh\u1EADp \u0111\xE3 h\u1EBFt h\u1EA1n.");
    window.addEventListener("rbac:expired", expired);
    window.addEventListener("rbac:refresh", refreshProfile);
    void refreshProfile();
    return () => {
      window.removeEventListener("rbac:expired", expired);
      window.removeEventListener("rbac:refresh", refreshProfile);
      profileRequest.current?.abort();
      clearTimeout(timer.current);
    };
  }, []);
  async function login(email, password) {
    const { data } = await api.post("/auth/tokens", { grantType: "password", email, password });
    sessionStorage.setItem(TOKEN, data.accessToken);
    try {
      const profile = await api.get("/me");
      setMe(profile.data);
      setNotice("");
    } catch (err) {
      sessionStorage.removeItem(TOKEN);
      throw err;
    }
  }
  if (loading) return /* @__PURE__ */ React.createElement("main", { className: "session-state", role: "status" }, "\u0110ang x\xE1c th\u1EF1c phi\xEAn \u0111\u0103ng nh\u1EADp\u2026");
  if (!me && sessionError) return /* @__PURE__ */ React.createElement("main", { className: "session-state" }, /* @__PURE__ */ React.createElement("p", { role: "alert" }, sessionError), /* @__PURE__ */ React.createElement("button", { onClick: refreshProfile }, "Th\u1EED l\u1EA1i"), /* @__PURE__ */ React.createElement("button", { onClick: () => logout() }, "V\u1EC1 trang \u0111\u0103ng nh\u1EADp"));
  if (!me) return /* @__PURE__ */ React.createElement(Login, { onLogin: login, notice });
  const tabs = [
    ["users", "Ng\u01B0\u1EDDi d\xF9ng", can(me, "users:read")],
    ["roles", "Vai tr\xF2", can(me, "roles:read")],
    ["profile", "H\u1ED3 s\u01A1 c\u1EE7a t\xF4i", true]
  ].filter(([, , visible]) => visible);
  const current = tabs.some(([key]) => key === tab) ? tab : tabs[0][0];
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("header", { className: "main-header" }, /* @__PURE__ */ React.createElement("div", { className: "header-inner" }, /* @__PURE__ */ React.createElement("div", { className: "brand" }, "Qu\u1EA3n l\xFD ng\u01B0\u1EDDi d\xF9ng v\xE0 ph\xE2n quy\u1EC1n"), /* @__PURE__ */ React.createElement("div", { className: "identity" }, /* @__PURE__ */ React.createElement("span", { className: "avatar", "aria-hidden": "true" }, initials(me.fullName)), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("strong", null, me.fullName), /* @__PURE__ */ React.createElement("small", null, me.email), /* @__PURE__ */ React.createElement("small", null, me.roles.map((role) => role.name).join(", ") || "Ch\u01B0a c\xF3 vai tr\xF2")), /* @__PURE__ */ React.createElement("button", { onClick: () => logout() }, "\u0110\u0103ng xu\u1EA5t")))), /* @__PURE__ */ React.createElement("nav", { "aria-label": "Ch\u1EE9c n\u0103ng", className: "navigation" }, /* @__PURE__ */ React.createElement("div", null, tabs.map(([key, title]) => /* @__PURE__ */ React.createElement("button", { key, className: current === key ? "current" : "", "aria-current": current === key ? "page" : void 0, onClick: () => setTab(key) }, title)))), /* @__PURE__ */ React.createElement("main", { className: "workspace" }, current === "users" && /* @__PURE__ */ React.createElement(UsersPage, { me, notify, refreshProfile }), current === "roles" && /* @__PURE__ */ React.createElement(RolesPage, { me, notify, refreshProfile }), current === "profile" && /* @__PURE__ */ React.createElement(Profile, { me })), toast && /* @__PURE__ */ React.createElement("div", { role: toast.isError ? "alert" : "status", className: "toast " + (toast.isError ? "toast-error" : "") }, toast.message));
}
ReactDOM.createRoot(document.getElementById("root")).render(/* @__PURE__ */ React.createElement(App, null));

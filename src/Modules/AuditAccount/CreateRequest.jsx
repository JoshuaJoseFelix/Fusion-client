/* eslint-disable no-use-before-define, react/function-component-definition, react/prop-types, no-unused-vars */
import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  MEDIA_BASE_URL,
  createObservation,
  createTA,
  exportReports,
  fetchDepartmentBudgets,
  fetchDirectorAuditorDashboard,
  fetchObservations,
  createDepartmentBudget,
  fetchReports,
  fetchRequests,
  fetchTA,
  flagAnomaly,
  saveDraftRequest,
  submitRequest as submitRequestApi,
  updateDepartmentBudget,
  updateObservation,
  updateRequestStatus,
  updateTA,
} from "./api";
import {
  initialObservationState,
  initialRequestState,
  initialTAState,
  validateRequest,
  validateTA,
} from "./models/requestModel";

const roleGroups = {
  finance: [
    "finance",
    "finance staff",
    "accounts",
    "accounts staff",
    "accountant",
    "accounts admin",
    "administrator",
    "adminstrator",
    "admin",
  ],
  dean: [
    "dean academic",
    "dean_s",
    "dean_rspc",
    "dean (p&d)",
    "dean (r&d)",
    "dean",
  ],
  director: ["director"],
  hod: ["hod", "head of department", "dept_admin", "department admin"],
  auditor: ["auditor", "audit", "internal auditor"],
};

const statusTone = {
  DRAFT: "#64748b",
  SUBMITTED: "#2563eb",
  FINANCE_VALIDATED: "#0891b2",
  ESCALATED: "#d97706",
  VALIDATED: "#16a34a",
  APPROVED: "#16a34a",
  CLOSED: "#15803d",
  REJECTED: "#dc2626",
  VERIFIED: "#0891b2",
  RESPONDED: "#7c3aed",
  OPEN: "#d97706",
};

const asRole = (role) => (role || "user").toLowerCase();
const hasRole = (role, list) => list.includes(asRole(role));
const hasAnyRole = (roles, list) => roles.some((role) => hasRole(role, list));
const selectedFiles = (fileList) => Array.from(fileList || []);
const selectedFileNames = (files = []) =>
  files.map((file) => file.name || file.original_name || file);
const fileUrl = (path) =>
  !path ? "" : path.startsWith("http") ? path : `${MEDIA_BASE_URL}${path}`;

const Field = ({ label, children }) => (
  <label style={styles.field}>
    <span style={styles.label}>{label}</span>
    {children}
  </label>
);

const Badge = ({ value }) => (
  <span style={{ ...styles.badge, background: statusTone[value] || "#475569" }}>
    {value}
  </span>
);

const Empty = ({ children }) => <p style={styles.empty}>{children}</p>;

const AttachmentLinks = ({ files = [] }) => {
  if (!files.length) return <span style={styles.emptyInline}>-</span>;
  return (
    <div style={styles.fileStack}>
      {files.map((file) => {
        const href = fileUrl(file.file_url || file.file);
        return (
          <div
            key={file.id || `${file.original_name}-${href}`}
            style={styles.fileRow}
          >
            <span style={styles.fileName}>{file.original_name}</span>
            <div style={styles.inlineActions}>
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                style={styles.linkButton}
              >
                Open
              </a>
              <a
                href={href}
                download={file.original_name}
                style={styles.linkButtonMuted}
              >
                Download
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
};

const AuditAccountPage = () => {
  const activeRole = asRole(useSelector((state) => state.user?.role));
  const storedRoles = useSelector((state) => {
    const roles = state.user?.roles;
    return Array.isArray(roles) ? roles : roles ? [roles] : [];
  });
  const normalizedRoles = useMemo(
    () => [...new Set([activeRole, ...storedRoles.map(asRole)])],
    [activeRole, storedRoles],
  );
  const [tab, setTab] = useState("requests");
  const [view, setView] = useState("mine");
  const [requestForm, setRequestForm] = useState(initialRequestState);
  const [taForm, setTAForm] = useState(initialTAState);
  const [observationForm, setObservationForm] = useState(
    initialObservationState,
  );
  const [requests, setRequests] = useState([]);
  const [taForms, setTAForms] = useState([]);
  const [observations, setObservations] = useState([]);
  const [reports, setReports] = useState(null);
  const [budgets, setBudgets] = useState([]);
  const [budgetForm, setBudgetForm] = useState({
    department: "",
    budget_head: "",
    amount: "",
  });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [observationResponses, setObservationResponses] = useState({});

  const access = useMemo(
    () => ({
      finance: hasAnyRole(normalizedRoles, roleGroups.finance),
      dean: hasAnyRole(normalizedRoles, roleGroups.dean),
      director: hasAnyRole(normalizedRoles, roleGroups.director),
      hod: hasAnyRole(normalizedRoles, roleGroups.hod),
      auditor: hasAnyRole(normalizedRoles, roleGroups.auditor),
    }),
    [normalizedRoles],
  );

  const user = useSelector((state) => state.user) || {};
  const authority = access.hod || access.dean || access.director;
  const reportAccess = access.finance || authority || access.auditor;

  const requestViews = [
    ["mine", "My Requests"],
    ...(access.finance ? [["finance", "Finance Queue"]] : []),
    ...(access.hod ? [["hod", "HoD Queue"]] : []),
    ...(access.dean ? [["dean", "Dean Queue"]] : []),
    ...(access.director ? [["director", "Director Queue"]] : []),
    ...(access.auditor ? [["auditor", "Audit View"]] : []),
    ...(access.finance || access.auditor ? [["all", "All Records"]] : []),
  ];

  const taViews = [
    ["mine", "My TA Forms"],
    ...(access.finance ? [["finance", "Finance TA Queue"]] : []),
    ...(authority ? [["authority", "High-Value Approval"]] : []),
    ...(access.auditor ? [["auditor", "Audit TA View"]] : []),
    ...(access.finance || access.auditor ? [["all", "All TA Forms"]] : []),
  ];

  const observationViews = [
    ["mine", "My Observations"],
    ...(access.auditor ? [["auditor", "Auditor Queue"]] : []),
    ...(access.finance || access.auditor ? [["all", "All Observations"]] : []),
  ];

  const loadData = async (selectedTab = tab, selectedView = view) => {
    setLoading(true);
    setMessage("");
    try {
      if (selectedTab === "requests") {
        const data = await fetchRequests(selectedView);
        setRequests(Array.isArray(data) ? data : []);
      }
      if (selectedTab === "ta") {
        const data = await fetchTA(selectedView);
        setTAForms(Array.isArray(data) ? data : []);
      }
      if (selectedTab === "observations") {
        const data = await fetchObservations(selectedView);
        setObservations(Array.isArray(data) ? data : []);
      }
      if (selectedTab === "budgets") {
        const data = await fetchDepartmentBudgets();
        setBudgets(Array.isArray(data) ? data : []);
      }
      if (selectedTab === "reports" && reportAccess) {
        const data = await fetchReports();
        setReports(
          data && typeof data === "object" && !Array.isArray(data)
            ? data
            : null,
        );
      }
    } catch (error) {
      setMessage(
        error?.response?.data?.error ||
          error.message ||
          "Unable to load module data.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(tab, view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, view, activeRole]);

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setView("mine");
    setSearchText("");
    setDepartmentFilter("");
  };

  const saveDraft = async () => {
    setLoading(true);
    try {
      const saved = await saveDraftRequest(requestForm);
      setRequestForm((current) => ({
        ...current,
        id: saved.id,
        status: saved.status,
        current_approver_role: saved.current_approver_role,
        anomaly_reason: saved.anomaly_reason,
      }));
      setMessage(`Draft #${saved.id} saved.`);
      await loadData("requests", view);
    } catch (error) {
      setMessage(error?.response?.data?.error || "Draft could not be saved.");
    } finally {
      setLoading(false);
    }
  };

  const submitRequest = async () => {
    const errors = validateRequest(requestForm);
    if (Object.keys(errors).length) {
      setMessage(Object.values(errors).join(". "));
      return;
    }
    setLoading(true);
    try {
      const draft = requestForm.id
        ? requestForm
        : await saveDraftRequest(requestForm);
      const submitted = await submitRequestApi(draft.id);
      setRequestForm(initialRequestState);
      setMessage(`Request #${submitted.id} submitted to Finance Staff.`);
      await loadData("requests", view);
    } catch (error) {
      setMessage(
        error?.response?.data?.error || "Request could not be submitted.",
      );
    } finally {
      setLoading(false);
    }
  };

  const submitTA = async () => {
    const errors = validateTA(taForm);
    if (Object.keys(errors).length) {
      setMessage(Object.values(errors).join(". "));
      return;
    }
    setLoading(true);
    try {
      const saved = await createTA(taForm);
      setTAForm(initialTAState);
      setMessage(`TA form #${saved.id} submitted.`);
      await loadData("ta", view);
    } catch (error) {
      setMessage(
        error?.response?.data?.error || "TA form could not be submitted.",
      );
    } finally {
      setLoading(false);
    }
  };

  const submitObservation = async () => {
    setLoading(true);
    try {
      const saved = await createObservation({
        ...observationForm,
        request:
          observationForm.target_workflow === "EXPENSE"
            ? observationForm.request
            : "",
        travel_allowance:
          observationForm.target_workflow === "TA"
            ? observationForm.travel_allowance
            : "",
      });
      setObservationForm(initialObservationState);
      setMessage(`Audit observation #${saved.id} raised.`);
      await loadData("observations", view);
    } catch (error) {
      setMessage(
        error?.response?.data?.error || "Observation could not be created.",
      );
    } finally {
      setLoading(false);
    }
  };

  const allocateBudget = async () => {
    const errors = [];
    if (!budgetForm.department) errors.push("Department is required");
    if (!budgetForm.budget_head) errors.push("Budget head is required");
    if (!budgetForm.amount || Number(budgetForm.amount) <= 0)
      errors.push("Allocation amount must be a positive number");
    if (errors.length) {
      setMessage(errors.join(". "));
      return;
    }

    setLoading(true);
    try {
      const saved = await createDepartmentBudget({
        department: budgetForm.department,
        budget_head: budgetForm.budget_head,
        amount: budgetForm.amount,
      });
      setBudgetForm({ department: "", budget_head: "", amount: "" });
      setMessage(
        `Budget allocated for ${saved.department} / ${saved.budget_head}.`,
      );
      await loadData("budgets", view);
    } catch (error) {
      setMessage(error?.response?.data?.error || "Budget allocation failed.");
    } finally {
      setLoading(false);
    }
  };

  const requestAction = async (id, action) => {
    const remarks = window.prompt("Remarks for this action", "") || "";
    setLoading(true);
    try {
      await updateRequestStatus(id, action, remarks);
      setMessage(`Request ${action.toLowerCase()} action recorded.`);
      await loadData("requests", view);
    } catch (error) {
      setMessage(error?.response?.data?.error || "Request action failed.");
    } finally {
      setLoading(false);
    }
  };

  const taAction = async (id, action) => {
    const remarks = window.prompt("Remarks for this action", "") || "";
    setLoading(true);
    try {
      await updateTA(id, action, remarks);
      setMessage(`TA ${action.toLowerCase()} action recorded.`);
      await loadData("ta", view);
    } catch (error) {
      setMessage(error?.response?.data?.error || "TA action failed.");
    } finally {
      setLoading(false);
    }
  };

  const updateObservationResponseDraft = (id, patch) => {
    setObservationResponses((current) => ({
      ...current,
      [id]: {
        response_text: "",
        response_documents: [],
        ...current[id],
        ...patch,
      },
    }));
  };

  const observationAction = async (id, action, payload = {}) => {
    let requestPayload = payload;
    if (action !== "RESPOND") {
      const promptLabel =
        action === "REOPEN" ? "Reopen remarks" : "Closure remarks";
      const remarks = window.prompt(promptLabel, "") || "";
      requestPayload = { remarks };
    } else if (!payload.response_text || !payload.response_documents?.length) {
      setMessage("Response text and supporting files are required.");
      return;
    }
    setLoading(true);
    try {
      await updateObservation(id, action, requestPayload);
      if (action === "RESPOND") {
        setObservationResponses((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        });
      }
      setMessage(`Observation ${action.toLowerCase()} action recorded.`);
      await loadData("observations", view);
    } catch (error) {
      setMessage(error?.response?.data?.error || "Observation action failed.");
    } finally {
      setLoading(false);
    }
  };

  const downloadReport = async () => {
    try {
      const blob = await exportReports();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "audit_account_report.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      setMessage(error?.response?.data?.error || "Report export failed.");
    }
  };

  const filterRows = (rows, fields) => {
    if (!Array.isArray(rows)) return [];
    return rows.filter((row) => {
      const needle = searchText.trim().toLowerCase();
      const departmentNeedle = departmentFilter.trim().toLowerCase();
      const matchesSearch =
        !needle ||
        fields.some((field) =>
          String(row[field] || "")
            .toLowerCase()
            .includes(needle),
        );
      const matchesDepartment =
        !departmentNeedle ||
        String(row.department || "")
          .toLowerCase()
          .includes(departmentNeedle);
      return matchesSearch && matchesDepartment;
    });
  };

  const filteredRequests = filterRows(requests, [
    "id",
    "type",
    "amount",
    "department",
    "status",
    "description",
  ]);
  const filteredTAForms = filterRows(taForms, [
    "id",
    "employee_username",
    "travel_from",
    "travel_to",
    "amount_claimed",
    "status",
    "purpose",
  ]);
  const filteredObservations = filterRows(observations, [
    "id",
    "target_workflow",
    "title",
    "details",
    "status",
    "response_text",
  ]);

  const activeViews =
    tab === "requests"
      ? requestViews
      : tab === "ta"
        ? taViews
        : observationViews;

  return (
    <div style={styles.page}>
      <style>{erpCss}</style>
      <div style={styles.breadcrumb}>
        <span>Dashboard</span>
        <span style={styles.chevron}>{">"}</span>
        <strong>Internal Audit</strong>
      </div>

      <div style={styles.moduleTabs}>
        <button
          type="button"
          style={tab === "requests" ? styles.activeModuleTab : styles.moduleTab}
          onClick={() => switchTab("requests")}
        >
          Expense / Voucher
        </button>
        <button
          type="button"
          style={tab === "ta" ? styles.activeModuleTab : styles.moduleTab}
          onClick={() => switchTab("ta")}
        >
          TA Forms
        </button>
        <button
          type="button"
          style={
            tab === "observations" ? styles.activeModuleTab : styles.moduleTab
          }
          onClick={() => switchTab("observations")}
        >
          Audit Observations
        </button>
        {access.director && (
          <button
            type="button"
            style={
              tab === "budgets" ? styles.activeModuleTab : styles.moduleTab
            }
            onClick={() => switchTab("budgets")}
          >
            Department Budgets
          </button>
        )}
        {reportAccess && (
          <button
            type="button"
            style={
              tab === "reports" ? styles.activeModuleTab : styles.moduleTab
            }
            onClick={() => switchTab("reports")}
          >
            Reports
          </button>
        )}
      </div>

      {message && <div style={styles.alert}>{message}</div>}
      {loading && <div style={styles.loading}>Working...</div>}

      {tab !== "reports" && (
        <ViewSwitcher views={activeViews} view={view} setView={setView} />
      )}

      {tab === "requests" && (
        <ModuleSection
          sidePanel={
            <FilterPanel
              title="Request Filters"
              firstLabel="Request"
              firstPlaceholder="Search by Request"
              secondLabel="Department"
              secondPlaceholder="Search by Department"
              searchText={searchText}
              departmentFilter={departmentFilter}
              setSearchText={setSearchText}
              setDepartmentFilter={setDepartmentFilter}
              activeRole={activeRole}
            />
          }
        >
          <RequestForm
            form={requestForm}
            setForm={setRequestForm}
            saveDraft={saveDraft}
            submitRequest={submitRequest}
          />
          <RequestTable
            requests={filteredRequests}
            access={access}
            onAction={requestAction}
            userId={user.id}
          />
        </ModuleSection>
      )}

      {tab === "ta" && (
        <ModuleSection
          sidePanel={
            <FilterPanel
              title="TA Filters"
              firstLabel="TA Form"
              firstPlaceholder="Search by TA / Employee"
              secondLabel="Department"
              secondPlaceholder="Search by Department"
              searchText={searchText}
              departmentFilter={departmentFilter}
              setSearchText={setSearchText}
              setDepartmentFilter={setDepartmentFilter}
              activeRole={activeRole}
            />
          }
        >
          <TAForm form={taForm} setForm={setTAForm} submitTA={submitTA} />
          <TATable
            rows={filteredTAForms}
            access={access}
            authority={authority}
            onAction={taAction}
          />
        </ModuleSection>
      )}

      {tab === "observations" && (
        <ModuleSection
          sidePanel={
            <FilterPanel
              title="Observation Filters"
              firstLabel="Observation"
              firstPlaceholder="Search by Observation"
              secondLabel="Department"
              secondPlaceholder="Search linked Department"
              searchText={searchText}
              departmentFilter={departmentFilter}
              setSearchText={setSearchText}
              setDepartmentFilter={setDepartmentFilter}
              activeRole={activeRole}
            />
          }
        >
          {(access.auditor || access.finance) && (
            <ObservationForm
              form={observationForm}
              setForm={setObservationForm}
              submitObservation={submitObservation}
            />
          )}
          <ObservationTable
            rows={filteredObservations}
            access={access}
            responseDrafts={observationResponses}
            onDraftChange={updateObservationResponseDraft}
            onAction={observationAction}
          />
        </ModuleSection>
      )}

      {tab === "budgets" && access.director && (
        <ModuleSection
          sidePanel={
            <FilterPanel
              title="Budget Filters"
              firstLabel="Search"
              firstPlaceholder="Search department or head"
              secondLabel="Department"
              secondPlaceholder="Search by Department"
              searchText={searchText}
              departmentFilter={departmentFilter}
              setSearchText={setSearchText}
              setDepartmentFilter={setDepartmentFilter}
              activeRole={activeRole}
            />
          }
        >
          <BudgetManagement
            budgets={budgets}
            budgetForm={budgetForm}
            setBudgetForm={setBudgetForm}
            onAllocate={allocateBudget}
            tab={tab}
          />
        </ModuleSection>
      )}

      {tab === "reports" && reportAccess && (
        <ReportsPanel reports={reports} downloadReport={downloadReport} />
      )}
    </div>
  );
};

const BudgetManagement = ({
  budgets,
  budgetForm,
  setBudgetForm,
  onAllocate,
}) => {
  const budgetHeads = [
    "Conference/Workshop",
    "Stationery",
    "Travel",
    "Equipment",
    "Miscellaneous",
  ];

  return (
    <div>
      <section style={styles.card}>
        <h3>Director Budget Allocation</h3>
        <p style={styles.subText}>
          Allocate or increase budget for a department and budget head.
        </p>
        <Field label="Department">
          <select
            style={styles.input}
            value={budgetForm.department}
            onChange={(event) =>
              setBudgetForm((current) => ({
                ...current,
                department: event.target.value,
              }))
            }
          >
            <option value="">Select department</option>
            <option value="ECE">ECE</option>
            <option value="CSE">CSE</option>
            <option value="ME">ME</option>
            <option value="CE">CE</option>
            <option value="Department of Physics">Physics</option>
            <option value="Department of Mathematics">Mathematics</option>
          </select>
        </Field>
        <Field label="Budget Head">
          <select
            style={styles.input}
            value={budgetForm.budget_head}
            onChange={(event) =>
              setBudgetForm((current) => ({
                ...current,
                budget_head: event.target.value,
              }))
            }
          >
            <option value="">Select budget head</option>
            {budgetHeads.map((head) => (
              <option key={head} value={head}>
                {head}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Amount">
          <input
            style={styles.input}
            type="number"
            value={budgetForm.amount}
            placeholder="Enter ₹ amount"
            onChange={(event) =>
              setBudgetForm((current) => ({
                ...current,
                amount: event.target.value,
              }))
            }
          />
        </Field>
        <button type="button" style={styles.primaryButton} onClick={onAllocate}>
          Allocate / Increase Budget
        </button>
      </section>

      <section style={styles.card}>
        <h3>Department Budgets</h3>
        <BudgetTable budgets={budgets} />
      </section>
    </div>
  );
};

const BudgetTable = ({ budgets = [] }) => (
  <div style={styles.tableWrapper}>
    <table style={styles.table}>
      <thead>
        <tr>
          <th>Department</th>
          <th>Budget Head</th>
          <th>Allocated</th>
          <th>Remaining</th>
        </tr>
      </thead>
      <tbody>
        {budgets.length ? (
          budgets.map((row) => (
            <tr key={`${row.department}-${row.budget_head}`}>
              <td>{row.department}</td>
              <td>{row.budget_head}</td>
              <td>₹{row.allocated_amount}</td>
              <td>₹{row.remaining_amount}</td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan="4" style={styles.empty}>
              No budget records available.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

const ViewSwitcher = ({ views, view, setView }) => (
  <div style={styles.viewSwitcher}>
    {views.map(([id, label]) => (
      <button
        key={id}
        type="button"
        style={view === id ? styles.activeViewButton : styles.viewButton}
        onClick={() => setView(id)}
      >
        {label}
      </button>
    ))}
  </div>
);

const ModuleSection = ({ children, sidePanel }) => (
  <div className="iaa-module-grid" style={styles.moduleGrid}>
    <main style={styles.mainPane}>{children}</main>
    <aside style={styles.sidePane}>{sidePanel}</aside>
  </div>
);

const FilterPanel = ({
  title,
  firstLabel,
  firstPlaceholder,
  secondLabel,
  secondPlaceholder,
  searchText,
  departmentFilter,
  setSearchText,
  setDepartmentFilter,
  activeRole,
}) => (
  <div style={styles.filterPanel}>
    <h3 style={styles.filterTitle}>{title}</h3>
    <p style={styles.roleHint}>Role: {activeRole}</p>
    <Field label={firstLabel}>
      <input
        style={styles.input}
        value={searchText}
        placeholder={firstPlaceholder}
        onChange={(event) => setSearchText(event.target.value)}
      />
    </Field>
    <Field label={secondLabel}>
      <input
        style={styles.input}
        value={departmentFilter}
        placeholder={secondPlaceholder}
        onChange={(event) => setDepartmentFilter(event.target.value)}
      />
    </Field>
    <button
      type="button"
      style={styles.resetButton}
      onClick={() => {
        setSearchText("");
        setDepartmentFilter("");
      }}
    >
      Reset Filters
    </button>
  </div>
);

const RequestForm = ({ form, setForm, saveDraft, submitRequest }) => (
  <section style={styles.card}>
    <h3>Create Expense / Voucher Request</h3>
    <Field label="Type">
      <select
        style={styles.input}
        value={form.type}
        disabled={form.status && form.status !== "DRAFT"}
        onChange={(e) => setForm({ ...form, type: e.target.value })}
      >
        <option value="">Select</option>
        <option value="EXPENSE">Expense</option>
        <option value="VOUCHER">Voucher</option>
      </select>
    </Field>
    <Field label="Amount">
      <input
        style={styles.input}
        type="number"
        value={form.amount}
        disabled={form.status && form.status !== "DRAFT"}
        onChange={(e) => setForm({ ...form, amount: e.target.value })}
      />
    </Field>
    <Field label="Department">
      <select
        style={styles.input}
        value={form.department}
        disabled={form.status && form.status !== "DRAFT"}
        onChange={(e) => setForm({ ...form, department: e.target.value })}
      >
        <option value="">Select Department</option>
        <option value="CSE">Computer Science Engineering</option>
        <option value="HE">Humanities and Engineering</option>
        <option value="MECH">Mechanical Engineering</option>
        <option value="SM">School of Management</option>
        <option value="ECE">Electronics and Communication Engineering</option>
        <option value="PG">Post Graduate</option>
        <option value="ACAD">Academic</option>
        <option value="ADMIN">Administration</option>
        <option value="DEV">Development</option>
        <option value="CULTURAL">Cultural</option>
      </select>
    </Field>
    <Field label="Budget Head">
      <input
        style={styles.input}
        value={form.budget_head}
        disabled={form.status && form.status !== "DRAFT"}
        onChange={(e) => setForm({ ...form, budget_head: e.target.value })}
        placeholder="e.g., Travel, Equipment, Supplies"
      />
    </Field>
    <Field label="Description">
      <textarea
        style={styles.textarea}
        value={form.description}
        disabled={form.status && form.status !== "DRAFT"}
        onChange={(e) => setForm({ ...form, description: e.target.value })}
      />
    </Field>
    <Field label="Documents">
      <input
        type="file"
        multiple
        disabled={form.status && form.status !== "DRAFT"}
        onChange={(e) =>
          setForm({ ...form, documents: selectedFiles(e.target.files) })
        }
      />
      <small style={styles.helperText}>
        {selectedFileNames(form.documents).join(", ") ||
          "No documents selected"}
      </small>
    </Field>
    <Field label="Current Approver">
      <input
        style={styles.input}
        value={form.current_approver_role || "-"}
        disabled
      />
    </Field>
    {form.anomaly_reason && (
      <Field label="Anomaly">
        <textarea
          style={styles.textarea}
          value={form.anomaly_reason}
          disabled
        />
      </Field>
    )}
    <div style={styles.actions}>
      <button style={styles.secondaryButton} onClick={saveDraft}>
        Save Draft
      </button>
      <button style={styles.primaryButton} onClick={submitRequest}>
        Submit to Finance
      </button>
    </div>
  </section>
);

const TAForm = ({ form, setForm, submitTA }) => (
  <section style={styles.card}>
    <h3>Submit Travel Allowance Form</h3>
    <Field label="Department">
      <select
        style={styles.input}
        value={form.department}
        onChange={(e) => setForm({ ...form, department: e.target.value })}
      >
        <option value="">Select Department</option>
        <option value="CSE">Computer Science Engineering</option>
        <option value="HE">Humanities and Engineering</option>
        <option value="MECH">Mechanical Engineering</option>
        <option value="SM">School of Management</option>
        <option value="ECE">Electronics and Communication Engineering</option>
        <option value="PG">Post Graduate</option>
        <option value="ACAD">Academic</option>
        <option value="ADMIN">Administration</option>
        <option value="DEV">Development</option>
        <option value="CULTURAL">Cultural</option>
      </select>
    </Field>
    {["travel_from", "travel_to"].map((key) => (
      <Field key={key} label={key.replace(/_/g, " ")}>
        <input
          style={styles.input}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      </Field>
    ))}
    <Field label="Start Date">
      <input
        style={styles.input}
        type="date"
        value={form.start_date}
        onChange={(e) => setForm({ ...form, start_date: e.target.value })}
      />
    </Field>
    <Field label="End Date">
      <input
        style={styles.input}
        type="date"
        value={form.end_date}
        onChange={(e) => setForm({ ...form, end_date: e.target.value })}
      />
    </Field>
    <Field label="Purpose">
      <textarea
        style={styles.textarea}
        value={form.purpose}
        onChange={(e) => setForm({ ...form, purpose: e.target.value })}
      />
    </Field>
    <Field label="Amount Claimed">
      <input
        style={styles.input}
        type="number"
        value={form.amount_claimed}
        onChange={(e) => setForm({ ...form, amount_claimed: e.target.value })}
      />
    </Field>
    <Field label="Tickets / Bills / Approvals">
      <input
        type="file"
        multiple
        onChange={(e) =>
          setForm({ ...form, documents: selectedFiles(e.target.files) })
        }
      />
      <small style={styles.helperText}>
        {selectedFileNames(form.documents).join(", ") ||
          "No documents selected"}
      </small>
    </Field>
    <button style={styles.primaryButton} onClick={submitTA}>
      Submit TA Form
    </button>
  </section>
);

const ObservationForm = ({ form, setForm, submitObservation }) => (
  <section style={styles.card}>
    <h3>Raise Audit Observation</h3>
    <Field label="Target Workflow">
      <select
        style={styles.input}
        value={form.target_workflow}
        onChange={(e) => setForm({ ...form, target_workflow: e.target.value })}
      >
        <option value="EXPENSE">Expense / Voucher</option>
        <option value="TA">TA Form</option>
      </select>
    </Field>
    <Field label={form.target_workflow === "TA" ? "TA ID" : "Request ID"}>
      <input
        style={styles.input}
        value={
          form.target_workflow === "TA" ? form.travel_allowance : form.request
        }
        onChange={(e) =>
          setForm({
            ...form,
            [form.target_workflow === "TA" ? "travel_allowance" : "request"]:
              e.target.value,
          })
        }
      />
    </Field>
    <Field label="Title">
      <input
        style={styles.input}
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
      />
    </Field>
    <Field label="Details">
      <textarea
        style={styles.textarea}
        value={form.details}
        onChange={(e) => setForm({ ...form, details: e.target.value })}
      />
    </Field>
    <Field label="Response Deadline">
      <input
        style={styles.input}
        type="date"
        value={form.response_deadline}
        onChange={(e) =>
          setForm({ ...form, response_deadline: e.target.value })
        }
      />
    </Field>
    <Field label="Evidence Documents">
      <input
        type="file"
        multiple
        onChange={(e) =>
          setForm({ ...form, documents: selectedFiles(e.target.files) })
        }
      />
      <small style={styles.helperText}>
        {selectedFileNames(form.documents).join(", ") ||
          "No documents selected"}
      </small>
    </Field>
    <button style={styles.primaryButton} onClick={submitObservation}>
      Raise Observation
    </button>
  </section>
);

const RequestTable = ({ requests = [], access, onAction, userId }) => (
  <section style={styles.cardWide}>
    <h3>Expense / Voucher Records</h3>
    {requests.length === 0 ? (
      <Empty>No requests available for this role/view.</Empty>
    ) : (
      <Table
        headers={[
          "ID",
          "Type",
          "Amount",
          "Department",
          "Status",
          "Approver",
          "Documents",
          "Progress",
          "Actions",
        ]}
      >
        {requests.map((row) => (
          <tr key={row.id}>
            <td>{row.id}</td>
            <td>{row.type}</td>
            <td>{row.amount}</td>
            <td>{row.department}</td>
            <td>
              <Badge value={row.status} />
            </td>
            <td>{row.current_approver_role || "-"}</td>
            <td>
              <AttachmentLinks files={row.attachments} />
            </td>
            <td>
              <Progress logs={row.action_logs} />
            </td>
            <td>
              <RequestActions
                row={row}
                access={access}
                onAction={onAction}
                userId={userId}
              />
            </td>
          </tr>
        ))}
      </Table>
    )}
  </section>
);

const RequestActions = ({ row, access, onAction, userId }) => {
  const roleCanApprove =
    (row.current_approver_role === "hod" && access.hod) ||
    (row.current_approver_role === "dean" && access.dean) ||
    (row.current_approver_role === "director" && access.director);
  if (row.created_by === userId) return null;
  if (access.finance && row.status === "SUBMITTED") {
    return (
      <ActionPair
        approve="VALIDATE"
        reject="REJECT"
        onAction={(action) => onAction(row.id, action)}
      />
    );
  }
  if (
    roleCanApprove &&
    ["FINANCE_VALIDATED", "ESCALATED"].includes(row.status)
  ) {
    return (
      <ActionPair
        approve="APPROVE"
        reject="REJECT"
        onAction={(action) => onAction(row.id, action)}
      />
    );
  }
  if (
    access.finance &&
    ["HOD_APPROVED", "DEAN_APPROVED", "DIRECTOR_APPROVED", "APPROVED"].includes(
      row.status,
    )
  ) {
    return (
      <button
        style={styles.smallButton}
        onClick={() => onAction(row.id, "CLOSE")}
      >
        Close
      </button>
    );
  }
  return "-";
};

const TATable = ({ rows = [], access, authority, onAction }) => (
  <section style={styles.cardWide}>
    <h3>TA Form Records</h3>
    {rows.length === 0 ? (
      <Empty>No TA forms available for this role/view.</Empty>
    ) : (
      <Table
        headers={[
          "ID",
          "Employee",
          "Route",
          "Amount",
          "High Value",
          "Status",
          "Documents",
          "Progress",
          "Actions",
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id}>
            <td>{row.id}</td>
            <td>{row.employee_username}</td>
            <td>
              {row.travel_from} to {row.travel_to}
            </td>
            <td>{row.amount_claimed}</td>
            <td>{row.high_value ? "Yes" : "No"}</td>
            <td>
              <Badge value={row.status} />
            </td>
            <td>
              <AttachmentLinks files={row.attachments} />
            </td>
            <td>
              <Progress logs={row.action_logs} />
            </td>
            <td>
              <TAActions
                row={row}
                access={access}
                authority={authority}
                onAction={onAction}
              />
            </td>
          </tr>
        ))}
      </Table>
    )}
  </section>
);

const TAActions = ({ row, access, authority, onAction }) => {
  const assignedAuthority =
    (row.current_approver_role === "hod" && access.hod) ||
    (row.current_approver_role === "dean" && access.dean) ||
    (row.current_approver_role === "director" && access.director);
  if (access.finance && row.status === "SUBMITTED") {
    return (
      <ActionPair
        approve="VERIFY"
        reject="REJECT"
        onAction={(action) => onAction(row.id, action)}
      />
    );
  }
  if (
    authority &&
    assignedAuthority &&
    row.status === "VERIFIED" &&
    row.high_value
  ) {
    return (
      <ActionPair
        approve="APPROVE"
        reject="REJECT"
        onAction={(action) => onAction(row.id, action)}
      />
    );
  }
  if (access.finance && row.status === "APPROVED") {
    return (
      <button
        style={styles.smallButton}
        onClick={() => onAction(row.id, "CLOSE")}
      >
        Close
      </button>
    );
  }
  return "-";
};

const ObservationTable = ({
  rows = [],
  access,
  responseDrafts,
  onDraftChange,
  onAction,
}) => (
  <section style={styles.cardWide}>
    <h3>Audit Observations</h3>
    {rows.length === 0 ? (
      <Empty>No observations available for this role/view.</Empty>
    ) : (
      <Table
        headers={[
          "ID",
          "Target",
          "Title",
          "Status",
          "Deadline",
          "Response",
          "Files",
          "Progress",
          "Actions",
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id}>
            <td>{row.id}</td>
            <td>
              {row.target_workflow} #
              {row.request || row.travel_allowance || "-"}
            </td>
            <td>{row.title}</td>
            <td>
              <Badge value={row.status} />
            </td>
            <td>{row.response_deadline || "-"}</td>
            <td>{row.response_text || "-"}</td>
            <td>
              <AttachmentLinks
                files={[
                  ...(row.attachments || []),
                  ...(row.response_attachments || []),
                ]}
              />
            </td>
            <td>
              <Progress logs={row.action_logs} />
            </td>
            <td>
              <ObservationActions
                row={row}
                access={access}
                draft={responseDrafts[row.id]}
                onDraftChange={onDraftChange}
                onAction={onAction}
              />
            </td>
          </tr>
        ))}
      </Table>
    )}
  </section>
);

const ObservationActions = ({
  row,
  access,
  draft,
  onDraftChange,
  onAction,
}) => {
  if (row.status === "OPEN" && row.can_respond)
    return (
      <div style={styles.responsePanel}>
        <textarea
          style={styles.compactTextarea}
          value={draft?.response_text || ""}
          placeholder="Add response summary"
          onChange={(event) =>
            onDraftChange(row.id, { response_text: event.target.value })
          }
        />
        <input
          type="file"
          multiple
          onChange={(event) =>
            onDraftChange(row.id, {
              response_documents: selectedFiles(event.target.files),
            })
          }
        />
        <small style={styles.helperText}>
          {selectedFileNames(draft?.response_documents).join(", ") ||
            "No evidence files selected"}
        </small>
        <button
          style={styles.smallButton}
          onClick={() =>
            onAction(row.id, "RESPOND", {
              response_text: draft?.response_text || "",
              response_documents: draft?.response_documents || [],
            })
          }
        >
          Submit Response
        </button>
      </div>
    );
  if (row.status === "OPEN") return "-";
  if (
    (access.auditor || access.finance) &&
    ["RESPONDED", "CLOSED"].includes(row.status)
  ) {
    return (
      <div style={styles.inlineActions}>
        <button
          style={styles.smallButton}
          onClick={() => onAction(row.id, "CLOSE")}
        >
          Close
        </button>
        <button
          style={styles.rejectButton}
          onClick={() => onAction(row.id, "REOPEN")}
        >
          Reopen
        </button>
      </div>
    );
  }
  return "-";
};

const ReportsPanel = ({ reports, downloadReport }) => {
  if (!reports) {
    return (
      <section style={styles.cardWide}>
        <div style={styles.reportHeader}>
          <h3>Reports & Dashboards</h3>
          <button style={styles.primaryButton} onClick={downloadReport}>
            Export CSV
          </button>
        </div>
        <Empty>No report data loaded.</Empty>
      </section>
    );
  }

  const counts = reports.counts || {};
  const requestsByStatus = reports.requests_by_status || {};
  const taByStatus = reports.ta_by_status || {};
  const observationsByStatus = reports.observations_by_status || {};
  const transactions = Array.isArray(reports.transactions)
    ? reports.transactions
    : [];

  return (
    <section style={styles.cardWide}>
      <div style={styles.reportHeader}>
        <h3>Reports & Dashboards</h3>
        <button style={styles.primaryButton} onClick={downloadReport}>
          Export CSV
        </button>
      </div>
      <div style={styles.metrics}>
        {Object.entries(counts).map(([key, value]) => (
          <div key={key} style={styles.metric}>
            <strong>{value}</strong>
            <span>{key.replace(/_/g, " ")}</span>
          </div>
        ))}
      </div>
      <Table headers={["Workflow", "Status Counts"]}>
        <tr>
          <td>Expense / Voucher</td>
          <td>{JSON.stringify(requestsByStatus)}</td>
        </tr>
        <tr>
          <td>TA Forms</td>
          <td>{JSON.stringify(taByStatus)}</td>
        </tr>
        <tr>
          <td>Audit Observations</td>
          <td>{JSON.stringify(observationsByStatus)}</td>
        </tr>
      </Table>
      {transactions.length > 0 && (
        <>
          <h4>Latest Transactions</h4>
          <Table
            headers={[
              "Time",
              "Workflow",
              "Decision",
              "From",
              "To",
              "Actor",
              "Remarks",
            ]}
          >
            {transactions.map((log) => (
              <tr key={log.id}>
                <td>{new Date(log.created_at).toLocaleString()}</td>
                <td>{log.workflow}</td>
                <td>{log.decision}</td>
                <td>{log.from_status || "-"}</td>
                <td>{log.to_status || "-"}</td>
                <td>{log.actor_name}</td>
                <td>{log.remarks || "-"}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </section>
  );
};

const ActionPair = ({ approve, reject, onAction }) => (
  <div style={styles.inlineActions}>
    <button style={styles.smallButton} onClick={() => onAction(approve)}>
      {approve}
    </button>
    <button style={styles.rejectButton} onClick={() => onAction(reject)}>
      {reject}
    </button>
  </div>
);

const Progress = ({ logs = [] }) => {
  if (!logs.length) return "No history";
  return logs
    .slice(0, 3)
    .map((log) => `${log.decision}: ${log.to_status || log.from_status}`)
    .join(" | ");
};

const Table = ({ headers, children }) => (
  <div style={styles.tableWrap}>
    <table className="iaa-erp-table" style={styles.table}>
      <thead>
        <tr>
          {headers.map((header) => (
            <th key={header} style={styles.th}>
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

const erpCss = `
  .iaa-erp-table td {
    padding: 14px 12px;
    border-right: 1px solid #d4d4d4;
    text-align: center;
    color: #161b22;
    font-size: 14px;
    vertical-align: top;
  }
  .iaa-erp-table td:last-child,
  .iaa-erp-table th:last-child {
    border-right: 0;
  }
  .iaa-erp-table tbody tr:nth-child(even) {
    background: #eaf7fc;
  }
  .iaa-erp-table tbody tr:nth-child(odd) {
    background: #fff;
  }
  .iaa-erp-table tbody tr:hover {
    background: #dff2fb;
  }
  @media (max-width: 1100px) {
    .iaa-module-grid {
      grid-template-columns: 1fr !important;
    }
  }
`;

const styles = {
  page: {
    padding: "12px 22px 26px",
    color: "#20252b",
    background: "#f5f6f7",
    minHeight: "100vh",
    fontFamily: "Arial, sans-serif",
  },
  breadcrumb: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    margin: "0 0 24px",
    paddingLeft: "4px",
    color: "#000",
    fontSize: "20px",
    fontWeight: 700,
  },
  chevron: {
    color: "#222",
    fontSize: "24px",
    lineHeight: 1,
    fontWeight: 400,
  },
  moduleTabs: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    borderBottom: "1px solid #c9cfd5",
    margin: "0 0 18px",
    maxWidth: "900px",
  },
  moduleTab: {
    padding: "11px 16px 14px",
    border: 0,
    borderBottom: "2px solid transparent",
    background: "transparent",
    color: "#1f2933",
    fontSize: "17px",
    cursor: "pointer",
  },
  activeModuleTab: {
    padding: "11px 16px 14px",
    border: 0,
    borderBottom: "2px solid #1e88e5",
    borderTopLeftRadius: "4px",
    borderTopRightRadius: "4px",
    background: "#eaf7ff",
    color: "#1e88e5",
    fontSize: "17px",
    cursor: "pointer",
  },
  viewSwitcher: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    marginBottom: "12px",
  },
  viewButton: {
    minWidth: "140px",
    padding: "9px 16px",
    border: "1px solid #1e88e5",
    borderRadius: "4px",
    background: "#fff",
    color: "#1e88e5",
    fontSize: "15px",
    fontWeight: 700,
    cursor: "pointer",
  },
  activeViewButton: {
    minWidth: "140px",
    padding: "9px 16px",
    border: "1px solid #1e88e5",
    borderRadius: "4px",
    background: "#2d8ede",
    color: "#fff",
    fontSize: "15px",
    fontWeight: 700,
    cursor: "pointer",
  },
  moduleGrid: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 360px",
    alignItems: "start",
    gap: "0",
  },
  mainPane: {
    minWidth: 0,
  },
  sidePane: {
    paddingLeft: "0",
    borderTop: "1px solid #8b8b8b",
  },
  card: {
    background: "transparent",
    border: "0",
    borderRadius: "0",
    padding: "0 0 12px",
    marginBottom: "0",
  },
  cardWide: {
    background: "transparent",
    borderRadius: "8px",
    padding: "0",
    overflow: "hidden",
  },
  filterPanel: {
    padding: "6px 0 0 0",
    background: "transparent",
  },
  filterTitle: {
    margin: "0 0 6px",
    fontSize: "17px",
    color: "#222",
    fontWeight: 500,
  },
  roleHint: {
    margin: "0 0 10px",
    color: "#5f6b76",
    fontSize: "12px",
    textTransform: "capitalize",
  },
  field: {
    display: "grid",
    gap: "6px",
    marginBottom: "7px",
  },
  label: {
    fontWeight: 400,
    color: "#111",
    fontSize: "15px",
    textTransform: "none",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "9px 12px",
    border: "1px solid #cdd6df",
    borderRadius: "4px",
    background: "#fff",
    color: "#26323d",
    fontSize: "14px",
    outline: "none",
  },
  textarea: {
    width: "100%",
    boxSizing: "border-box",
    padding: "9px 12px",
    border: "1px solid #cdd6df",
    borderRadius: "4px",
    background: "#fff",
    color: "#26323d",
    fontSize: "14px",
    minHeight: "72px",
    outline: "none",
  },
  helperText: {
    color: "#5f6b76",
    fontSize: "12px",
  },
  actions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    marginTop: "8px",
  },
  primaryButton: {
    padding: "8px 14px",
    border: "1px solid #1e88e5",
    borderRadius: "4px",
    background: "#2d8ede",
    color: "#fff",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 700,
  },
  secondaryButton: {
    padding: "8px 14px",
    border: "1px solid #1e88e5",
    borderRadius: "4px",
    background: "#fff",
    color: "#1e88e5",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 700,
  },
  resetButton: {
    marginTop: "6px",
    padding: "8px 12px",
    border: "1px solid #9dc9ef",
    borderRadius: "4px",
    background: "#eaf7ff",
    color: "#1e88e5",
    cursor: "pointer",
    fontSize: "13px",
  },
  smallButton: {
    padding: "6px 10px",
    border: "1px solid #1e88e5",
    borderRadius: "4px",
    background: "#2d8ede",
    color: "#fff",
    cursor: "pointer",
    fontSize: "12px",
  },
  rejectButton: {
    padding: "6px 10px",
    border: "1px solid #d33",
    borderRadius: "4px",
    background: "#fff",
    color: "#d33",
    cursor: "pointer",
    fontSize: "12px",
  },
  inlineActions: {
    display: "flex",
    gap: "5px",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  tableWrap: {
    overflowX: "auto",
    border: "1px solid #d4d4d4",
    borderRadius: "8px",
    background: "#fff",
  },
  table: {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: "14px",
  },
  th: {
    textAlign: "center",
    padding: "14px 12px",
    background: "#cfe7f6",
    color: "#2d98df",
    borderRight: "1px solid #b9d5e7",
    fontSize: "16px",
    fontWeight: 700,
  },
  badge: {
    color: "#fff",
    padding: "4px 9px",
    borderRadius: "4px",
    whiteSpace: "nowrap",
    fontSize: "12px",
  },
  empty: {
    color: "#64748b",
    padding: "14px 0",
    fontSize: "14px",
  },
  alert: {
    padding: "9px 12px",
    border: "1px solid #9dc9ef",
    borderRadius: "4px",
    background: "#eaf7ff",
    color: "#1f6fa8",
    marginBottom: "12px",
    maxWidth: "900px",
  },
  loading: {
    padding: "8px 12px",
    color: "#1e88e5",
    fontWeight: 700,
  },
  reportHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "16px",
    marginBottom: "12px",
  },
  metrics: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "12px",
    margin: "16px 0",
  },
  metric: {
    display: "grid",
    gap: "4px",
    padding: "12px",
    border: "1px solid #b9d5e7",
    borderRadius: "6px",
    background: "#eaf7fc",
  },
  responsePanel: {
    display: "grid",
    gap: "6px",
    minWidth: "190px",
  },
  compactTextarea: {
    width: "100%",
    minHeight: "64px",
    boxSizing: "border-box",
    padding: "8px 10px",
    border: "1px solid #cdd6df",
    borderRadius: "4px",
    background: "#fff",
    color: "#26323d",
    fontSize: "13px",
    outline: "none",
  },
  fileStack: {
    display: "grid",
    gap: "6px",
    minWidth: "170px",
    textAlign: "left",
  },
  fileRow: {
    display: "grid",
    gap: "4px",
    padding: "6px 8px",
    border: "1px solid #dbe4ec",
    borderRadius: "6px",
    background: "#f8fbfd",
  },
  fileName: {
    fontSize: "12px",
    color: "#334155",
    wordBreak: "break-word",
  },
  linkButton: {
    padding: "5px 8px",
    border: "1px solid #1e88e5",
    borderRadius: "4px",
    background: "#eaf7ff",
    color: "#1e88e5",
    fontSize: "12px",
    textDecoration: "none",
  },
  linkButtonMuted: {
    padding: "5px 8px",
    border: "1px solid #cbd5e1",
    borderRadius: "4px",
    background: "#fff",
    color: "#475569",
    fontSize: "12px",
    textDecoration: "none",
  },
  emptyInline: {
    color: "#94a3b8",
    fontSize: "12px",
  },
};

export default AuditAccountPage;

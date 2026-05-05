export const initialRequestState = {
  type: "",
  amount: "",
  department: "",
  description: "",
  budget_head: "",
  documents: [],
  status: "DRAFT",
};

export const initialTAState = {
  department: "",
  travel_from: "",
  travel_to: "",
  start_date: "",
  end_date: "",
  purpose: "",
  amount_claimed: "",
  documents: [],
};

export const initialObservationState = {
  target_workflow: "EXPENSE",
  request: "",
  travel_allowance: "",
  title: "",
  details: "",
  response_deadline: "",
  documents: [],
};

export const validateRequest = (data) => {
  const errors = {};
  if (!data.type) errors.type = "Type is required";
  if (!data.amount) errors.amount = "Amount is required";
  if (!data.department) errors.department = "Department is required";
  if (!data.budget_head) errors.budget_head = "Budget head is required";
  if (!data.documents?.length)
    errors.documents = "Supporting documents are required";
  return errors;
};

export const validateTA = (data) => {
  const errors = {};
  [
    "department",
    "travel_from",
    "travel_to",
    "purpose",
    "amount_claimed",
  ].forEach((key) => {
    if (!data[key]) errors[key] = `${key.replace(/_/g, " ")} is required`;
  });
  if (data.start_date && data.end_date) {
    const start = new Date(data.start_date);
    const end = new Date(data.end_date);
    if (start >= end) {
      errors.end_date = "End date must be after start date";
    }
  }
  if (!data.documents?.length)
    errors.documents = "Supporting documents are required";
  return errors;
};

import React, { useState } from "react";
import PropTypes from "prop-types";
import { validateRequest } from "../models/requestModel";

function RequestActions({ form, onSaveDraft, onSubmit }) {
  const [loading, setLoading] = useState({
    draft: false,
    submit: false,
  });

  const handleSaveDraft = async () => {
    setLoading((prev) => ({ ...prev, draft: true }));
    await onSaveDraft(form);
    setLoading((prev) => ({ ...prev, draft: false }));
  };

  const handleSubmit = async () => {
    const errors = validateRequest(form);

    if (Object.keys(errors).length > 0) {
      alert("Fill required fields");
      return;
    }

    setLoading((prev) => ({ ...prev, submit: true }));
    await onSubmit(form);
    setLoading((prev) => ({ ...prev, submit: false }));
  };

  return (
    <div className="fusion-actions">
      <button onClick={handleSaveDraft}>
        {loading.draft ? "Saving..." : "Save Draft"}
      </button>

      <button onClick={handleSubmit}>
        {loading.submit ? "Submitting..." : "Submit"}
      </button>
    </div>
  );
}

RequestActions.propTypes = {
  form: PropTypes.shape({}).isRequired,
  onSaveDraft: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

export default RequestActions;

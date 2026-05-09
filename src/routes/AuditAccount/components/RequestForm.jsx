import React, { useState } from "react";
import PropTypes from "prop-types";
import RequestActions from "./RequestActions";
import FileUpload from "./FileUpload";
import { initialRequestState } from "../models/requestModel";

function RequestForm({ onSaveDraft, onSubmit }) {
  const [form, setForm] = useState(initialRequestState);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleFileUpload = (files) => {
    setForm({ ...form, documents: files });
  };

  return (
    <div className="fusion-card">
      <h3>Create Expense / Voucher Request</h3>

      <div className="form-group">
        <label>Type</label>
        <select name="type" value={form.type} onChange={handleChange}>
          <option value="">Select</option>
          <option value="EXPENSE">Expense</option>
          <option value="VOUCHER">Voucher</option>
        </select>
      </div>

      <div className="form-group">
        <label>Amount</label>
        <input
          type="number"
          name="amount"
          value={form.amount}
          onChange={handleChange}
        />
      </div>

      <div className="form-group">
        <label>Department</label>
        <select
          name="department"
          value={form.department}
          onChange={handleChange}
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
      </div>

      <div className="form-group">
        <label>Description</label>
        <textarea
          name="description"
          value={form.description}
          onChange={handleChange}
        />
      </div>

      <FileUpload onUpload={handleFileUpload} />

      <RequestActions
        form={form}
        onSaveDraft={onSaveDraft}
        onSubmit={onSubmit}
      />
    </div>
  );
}

RequestForm.propTypes = {
  onSaveDraft: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

export default RequestForm;

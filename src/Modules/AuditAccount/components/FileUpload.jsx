import React from "react";
import PropTypes from "prop-types";

function FileUpload({ onUpload }) {
  const handleFiles = (e) => {
    onUpload([...e.target.files]);
  };

  return (
    <div className="form-group">
      <label>Upload Documents</label>
      <input type="file" multiple onChange={handleFiles} />
    </div>
  );
}

FileUpload.propTypes = {
  onUpload: PropTypes.func.isRequired,
};

export default FileUpload;

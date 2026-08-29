// backend/controllers/documentController.js
// Handles STEP 5: document uploads (PAN card, Aadhaar front, Aadhaar back)

const pool = require('../config/db');
const { logActivity } = require('../utils/activityLogger');

// POST /upload-documents
// multipart/form-data fields: panCard, aadhaarFront, aadhaarBack
async function uploadDocuments(req, res) {
  const { customerId } = req.user;
  const ip = req.ip;
  const files = req.files; // { panCard: [...], aadhaarFront: [...], aadhaarBack: [...] }

  if (!files || Object.keys(files).length === 0) {
    return res.status(400).json({ success: false, message: 'No files uploaded' });
  }

  const typeMap = {
    panCard: 'PAN_CARD',
    aadhaarFront: 'AADHAAR_FRONT',
    aadhaarBack: 'AADHAAR_BACK'
  };

  try {
    const inserted = [];

    for (const fieldName of Object.keys(files)) {
      const file = files[fieldName][0];
      const documentType = typeMap[fieldName];
      if (!documentType) continue;

      // Delete previous document of this type if existing to prevent duplicates
      await pool.query('DELETE FROM documents WHERE user_id = ? AND document_type = ?', [customerId, documentType]);

      await pool.query(
        `INSERT INTO documents (user_id, document_type, file_path, file_size, mime_type)
         VALUES (?, ?, ?, ?, ?)`,
        [customerId, documentType, file.filename, file.size, file.mimetype]
      );

      inserted.push({ documentType, fileName: file.filename });
    }

    await logActivity({ customerId, action: 'DOCUMENT_UPLOADED', description: `Uploaded: ${inserted.map(i => i.documentType).join(', ')}`, ipAddress: ip });

    return res.status(201).json({ success: true, message: 'Documents uploaded successfully', documents: inserted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error uploading documents' });
  }
}

module.exports = { uploadDocuments };

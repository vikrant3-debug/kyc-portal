// backend/controllers/documentController.js
// Handles STEP 5: document uploads (PAN card, Aadhaar front/back, customer photo)

const pool = require('../config/db');
const { logActivity } = require('../utils/activityLogger');
const fs = require('fs/promises');
const path = require('path');

// POST /upload-documents
// multipart/form-data fields: panCard, aadhaarFront, aadhaarBack
async function uploadDocuments(req, res) {
  const { customerId } = req.user;
  const ip = req.ip;
  const files = req.files; // { panCard: [...], aadhaarFront: [...], aadhaarBack: [...], customerPhoto: [...] }

  if (!files || Object.keys(files).length === 0) {
    return res.status(400).json({ success: false, message: 'No files uploaded' });
  }

  const typeMap = {
    panCard: 'PAN_CARD',
    aadhaarFront: 'AADHAAR_FRONT',
    aadhaarBack: 'AADHAAR_BACK',
    customerPhoto: 'CUSTOMER_PHOTO'
  };

  try {
    const inserted = [];

    for (const fieldName of Object.keys(files)) {
      const file = files[fieldName][0];
      const documentType = typeMap[fieldName];
      if (!documentType) continue;

      // Replace the previous record and remove its local file after the new
      // record is safely stored, avoiding orphaned copies of identity documents.
      const [previousDocs] = await pool.query(
        'SELECT file_path FROM documents WHERE user_id = ? AND document_type = ?',
        [customerId, documentType]
      );
      await pool.query('DELETE FROM documents WHERE user_id = ? AND document_type = ?', [customerId, documentType]);

      await pool.query(
        `INSERT INTO documents (user_id, document_type, file_path, file_size, mime_type)
         VALUES (?, ?, ?, ?, ?)`,
        [customerId, documentType, file.filename, file.size, file.mimetype]
      );

      inserted.push({ documentType, fileName: file.filename });
      await Promise.all(previousDocs.map(async ({ file_path }) => {
        const previousPath = path.join(__dirname, '..', 'uploads', path.basename(file_path));
        try { await fs.unlink(previousPath); } catch (unlinkErr) {
          if (unlinkErr.code !== 'ENOENT') console.error('Could not remove replaced document:', unlinkErr.message);
        }
      }));
    }

    await logActivity({ customerId, action: 'DOCUMENT_UPLOADED', description: `Uploaded: ${inserted.map(i => i.documentType).join(', ')}`, ipAddress: ip });

    return res.status(201).json({ success: true, message: 'Documents uploaded successfully', documents: inserted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error uploading documents' });
  }
}

module.exports = { uploadDocuments };

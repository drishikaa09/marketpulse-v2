const mongoose = require('mongoose');

const LEAD_STATUSES = Object.freeze([
  'new',
  'contacted',
  'qualified',
  'proposal',
  'negotiation',
  'converted',
  'lost',
]);

const noteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: [1, 'Note text is required'],
      maxlength: [2000, 'Note cannot exceed 2000 characters'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: true }
);

const leadSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contact',
    },
    status: {
      type: String,
      enum: LEAD_STATUSES,
      default: 'new',
      required: true,
      index: true,
    },
    value: {
      type: Number,
      min: [0, 'Lead value cannot be negative'],
      default: 0,
    },
    followUpDate: {
      type: Date,
    },
    notes: {
      type: [noteSchema],
      default: () => [],
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

leadSchema.index({ assignedTo: 1, status: 1 });

const Lead = mongoose.models.Lead || mongoose.model('Lead', leadSchema);

module.exports = { Lead, LEAD_STATUSES };

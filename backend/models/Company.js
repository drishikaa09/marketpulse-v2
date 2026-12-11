const mongoose = require('mongoose');

const COMPANY_SIZES = Object.freeze(['small', 'medium', 'large']);
const COMPANY_STATUSES = Object.freeze(['prospect', 'customer', 'inactive']);

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [1, 'Company name is required'],
      maxlength: [200, 'Company name cannot exceed 200 characters'],
    },
    website: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [255, 'Website cannot exceed 255 characters'],
      unique: true,
      sparse: true,
    },
    industry: {
      type: String,
      trim: true,
      maxlength: [100, 'Industry cannot exceed 100 characters'],
      index: true,
    },
    location: {
      type: String,
      trim: true,
      maxlength: [150, 'Location cannot exceed 150 characters'],
      index: true,
    },
    employeeCount: {
      type: Number,
      min: [0, 'Employee count must be at least 0'],
      validate: {
        validator: (value) => value === undefined || Number.isInteger(value),
        message: 'Employee count must be an integer',
      },
    },
    annualRevenue: {
      type: Number,
      min: [0, 'Annual revenue must be at least 0'],
    },
    size: {
      type: String,
      enum: COMPANY_SIZES,
      lowercase: true,
      index: true,
    },
    status: {
      type: String,
      enum: COMPANY_STATUSES,
      default: 'prospect',
      lowercase: true,
      required: true,
      index: true,
    },
    intentScore: {
      type: Number,
      default: 0,
      min: [0, 'Intent score must be at least 0'],
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

companySchema.index({ createdAt: -1 });

const Company = mongoose.models.Company || mongoose.model('Company', companySchema);

module.exports = {
  Company,
  COMPANY_SIZES,
  COMPANY_STATUSES,
};

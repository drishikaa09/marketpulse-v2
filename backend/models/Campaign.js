const mongoose = require('mongoose');
const { COMPANY_SIZES } = require('./Company');

const CAMPAIGN_STATUSES = Object.freeze(['draft', 'active', 'completed']);

const campaignSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Campaign name is required'],
      trim: true,
      minlength: [1, 'Campaign name is required'],
      maxlength: [200, 'Campaign name cannot exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    targetIndustry: {
      type: String,
      trim: true,
      maxlength: [100, 'Target industry cannot exceed 100 characters'],
    },
    targetLocation: {
      type: String,
      trim: true,
      maxlength: [150, 'Target location cannot exceed 150 characters'],
    },
    targetSizes: {
      type: [String],
      enum: COMPANY_SIZES,
      default: undefined,
    },
    minIntentScore: {
      type: Number,
      default: 0,
      min: [0, 'Minimum intent score must be at least 0'],
      max: [100, 'Minimum intent score cannot exceed 100'],
    },
    startDate: {
      type: Date,
    },
    endDate: {
      type: Date,
      validate: {
        validator(value) {
          if (!value || !this.startDate) {
            return true;
          }
          return value.getTime() >= this.startDate.getTime();
        },
        message: 'End date must be on or after start date',
      },
    },
    status: {
      type: String,
      enum: CAMPAIGN_STATUSES,
      default: 'draft',
      required: true,
      index: true,
    },
    goalConvertedLeads: {
      type: Number,
      min: [0, 'Goal converted leads must be at least 0'],
      validate: {
        validator: (value) => value === undefined || Number.isInteger(value),
        message: 'Goal converted leads must be an integer',
      },
    },
    targetReachedNotifiedAt: {
      type: Date,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

const Campaign = mongoose.models.Campaign || mongoose.model('Campaign', campaignSchema);

module.exports = {
  Campaign,
  CAMPAIGN_STATUSES,
};

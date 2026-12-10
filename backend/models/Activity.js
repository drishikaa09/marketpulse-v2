const mongoose = require('mongoose');

const ACTIVITY_EVENT_TYPES = Object.freeze([
  'homepage_visit',
  'product_page_visit',
  'pricing_page_visit',
  'brochure_download',
  'contact_form_submission',
  'repeated_visit',
]);

const activitySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    eventType: {
      type: String,
      enum: ACTIVITY_EVENT_TYPES,
      required: true,
    },
    page: {
      type: String,
      trim: true,
    },
    sessionId: {
      type: String,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    occurredAt: {
      type: Date,
      default: Date.now,
    },
    points: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

activitySchema.index({ companyId: 1, occurredAt: -1 });

const Activity =
  mongoose.models.Activity || mongoose.model('Activity', activitySchema);

module.exports = {
  Activity,
  ACTIVITY_EVENT_TYPES,
};

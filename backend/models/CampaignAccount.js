const mongoose = require('mongoose');

const campaignAccountSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

campaignAccountSchema.index({ campaignId: 1, companyId: 1 }, { unique: true });

const CampaignAccount =
  mongoose.models.CampaignAccount ||
  mongoose.model('CampaignAccount', campaignAccountSchema);

module.exports = {
  CampaignAccount,
};

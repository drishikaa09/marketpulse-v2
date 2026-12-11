const leadService = require('../services/leadService');

const toId = (value) => (value === undefined || value === null ? value : String(value._id || value));

const serializeLead = (lead) => ({
  id: lead.id,
  companyId: toId(lead.companyId),
  contactId: toId(lead.contactId),
  status: lead.status,
  value: lead.value,
  followUpDate: lead.followUpDate,
  notes: (lead.notes || []).map((note) => ({
    id: note.id,
    text: note.text,
    author: toId(note.author),
    createdAt: note.createdAt,
  })),
  assignedTo: toId(lead.assignedTo),
  createdBy: toId(lead.createdBy),
  createdAt: lead.createdAt,
  updatedAt: lead.updatedAt,
});

const getLeads = async (req, res) => {
  const leads = await leadService.listLeads(req.query, req.user);
  return res.status(200).json({
    success: true,
    data: { leads: leads.map(serializeLead) },
  });
};

const createLead = async (req, res) => {
  const lead = await leadService.createLead(req.body, req.user);
  return res.status(201).json({
    success: true,
    data: { lead: serializeLead(lead) },
  });
};

const updateLead = async (req, res) => {
  const lead = await leadService.updateLead(req.params.id, req.body, req.user);
  return res.status(200).json({
    success: true,
    data: { lead: serializeLead(lead) },
  });
};

const updateLeadStatus = async (req, res) => {
  const lead = await leadService.updateLeadStatus(req.params.id, req.body, req.user);
  return res.status(200).json({
    success: true,
    data: { lead: serializeLead(lead) },
  });
};

const addLeadNote = async (req, res) => {
  const lead = await leadService.addLeadNote(req.params.id, req.body, req.user);
  return res.status(201).json({
    success: true,
    data: { lead: serializeLead(lead) },
  });
};

module.exports = {
  getLeads,
  createLead,
  updateLead,
  updateLeadStatus,
  addLeadNote,
};

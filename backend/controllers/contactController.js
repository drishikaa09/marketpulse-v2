const contactService = require('../services/contactService');

const serializeContact = (contact) => ({
  id: contact.id,
  firstName: contact.firstName,
  lastName: contact.lastName,
  email: contact.email,
  phone: contact.phone,
  designation: contact.designation,
  companyId: String(contact.companyId),
  createdAt: contact.createdAt,
  updatedAt: contact.updatedAt,
});

const getContacts = async (req, res) => {
  const contacts = await contactService.listContacts(req.query, req.user);
  return res.status(200).json({
    success: true,
    data: { contacts: contacts.map(serializeContact) },
  });
};

const createContact = async (req, res) => {
  const contact = await contactService.createContact(req.body, req.user);
  return res.status(201).json({
    success: true,
    data: { contact: serializeContact(contact) },
  });
};

module.exports = {
  getContacts,
  createContact,
};

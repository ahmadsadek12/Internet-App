const { getCollection } = require('../config/mongo');
const { Long } = require('mongodb');

/**
 * Ticket Service - MongoDB operations for tickets collection
 */

/**
 * Create a new ticket
 */
async function createTicket(userId, ispId, subject, description, priority = 'MEDIUM') {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type (int64) as required by schema
  const userIdLong = Long.fromNumber(typeof userId === 'number' ? userId : parseInt(userId, 10));
  const ispIdLong = Long.fromNumber(typeof ispId === 'number' ? ispId : parseInt(ispId, 10));
  
  const ticket = {
    userId: userIdLong,
    ispId: ispIdLong,
    subject: String(subject),
    description: String(description),
    status: 'OPEN',
    priority: String(priority).toUpperCase(),
    createdAt: new Date(),
    updatedAt: new Date(),
    resolvedAt: null,
    assignedTo: null,
    messages: []
  };
  
  const result = await collection.insertOne(ticket);
  return result.insertedId;
}

/**
 * Get tickets for a user
 */
async function getTicketsByUser(userId, filters = {}) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const userIdLong = Long.fromNumber(typeof userId === 'number' ? userId : parseInt(userId, 10));
  
  const query = { userId: userIdLong };
  
  if (filters.status) {
    query.status = String(filters.status).toUpperCase();
  }
  
  const options = {
    sort: { createdAt: -1 }
  };
  
  if (filters.limit) {
    options.limit = parseInt(filters.limit, 10);
  }
  
  const cursor = collection.find(query, options);
  const tickets = await cursor.toArray();
  
  return tickets;
}

/**
 * Get ticket by ID (for a specific user)
 */
async function getTicketById(ticketId, userId) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const userIdLong = Long.fromNumber(typeof userId === 'number' ? userId : parseInt(userId, 10));
  
  const ticket = await collection.findOne({
    _id: ticketId,
    userId: userIdLong
  });
  
  return ticket;
}

/**
 * Add a message to a ticket (customer response)
 */
async function addMessageToTicket(ticketId, userId, message, isCustomer = true) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const userIdLong = Long.fromNumber(typeof userId === 'number' ? userId : parseInt(userId, 10));
  
  const messageObj = {
    userId: userIdLong,
    message: String(message),
    isCustomer: isCustomer === true,
    sentAt: new Date()
  };
  
  const result = await collection.updateOne(
    { _id: ticketId, userId: userIdLong },
    {
      $push: { messages: messageObj },
      $set: { updatedAt: new Date() }
    }
  );
  
  return result.modifiedCount > 0;
}

/**
 * Get tickets for an ISP
 */
async function getTicketsByIsp(ispId, filters = {}) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const ispIdLong = Long.fromNumber(typeof ispId === 'number' ? ispId : parseInt(ispId, 10));
  
  const query = { ispId: ispIdLong };
  
  if (filters.status) {
    query.status = String(filters.status).toUpperCase();
  }
  
  if (filters.priority) {
    query.priority = String(filters.priority).toUpperCase();
  }
  
  const options = {
    sort: { createdAt: -1 }
  };
  
  if (filters.limit) {
    options.limit = parseInt(filters.limit, 10);
  }
  
  const cursor = collection.find(query, options);
  const tickets = await cursor.toArray();
  
  return tickets;
}

/**
 * Get ticket by ID (for ISP - no user restriction)
 */
async function getTicketByIdForIsp(ticketId, ispId) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const ispIdLong = Long.fromNumber(typeof ispId === 'number' ? ispId : parseInt(ispId, 10));
  
  const ticket = await collection.findOne({
    _id: ticketId,
    ispId: ispIdLong
  });
  
  return ticket;
}

/**
 * Update ticket priority
 */
async function updateTicketPriority(ticketId, ispId, priority) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const ispIdLong = Long.fromNumber(typeof ispId === 'number' ? ispId : parseInt(ispId, 10));
  
  const result = await collection.updateOne(
    { _id: ticketId, ispId: ispIdLong },
    {
      $set: {
        priority: String(priority).toUpperCase(),
        updatedAt: new Date()
      }
    }
  );
  
  return result.modifiedCount > 0;
}

/**
 * Update ticket status
 */
async function updateTicketStatus(ticketId, ispId, status) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const ispIdLong = Long.fromNumber(typeof ispId === 'number' ? ispId : parseInt(ispId, 10));
  
  const update = {
    status: String(status).toUpperCase(),
    updatedAt: new Date()
  };
  
  // If status is CLOSED or RESOLVED, set resolvedAt
  if (status === 'CLOSED' || status === 'RESOLVED') {
    update.resolvedAt = new Date();
  }
  
  const result = await collection.updateOne(
    { _id: ticketId, ispId: ispIdLong },
    { $set: update }
  );
  
  return result.modifiedCount > 0;
}

/**
 * Add ISP message to a ticket (ISP response)
 */
async function addIspMessageToTicket(ticketId, ispId, userId, message) {
  const collection = await getCollection('tickets');
  
  // Convert to MongoDB Long type for query
  const ispIdLong = Long.fromNumber(typeof ispId === 'number' ? ispId : parseInt(ispId, 10));
  const userIdLong = Long.fromNumber(typeof userId === 'number' ? userId : parseInt(userId, 10));
  
  const messageObj = {
    userId: userIdLong,
    message: String(message),
    isCustomer: false,
    sentAt: new Date()
  };
  
  const result = await collection.updateOne(
    { _id: ticketId, ispId: ispIdLong },
    {
      $push: { messages: messageObj },
      $set: { updatedAt: new Date() }
    }
  );
  
  return result.modifiedCount > 0;
}

module.exports = {
  createTicket,
  getTicketsByUser,
  getTicketById,
  addMessageToTicket,
  getTicketsByIsp,
  getTicketByIdForIsp,
  updateTicketPriority,
  updateTicketStatus,
  addIspMessageToTicket
};


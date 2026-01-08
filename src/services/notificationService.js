const { getCollection } = require('../config/mongo');
const pool = require('../config/sql');

/**
 * Notification Service - MongoDB operations for notifications
 */

/**
 * Notify a single user
 */
async function notifyUser(recipientUserId, type, title, message, payload = null, options = {}) {
  const collection = await getCollection('notifications');
  
  // Ensure userId is a number (MongoDB validation requires number type)
  const userId = typeof recipientUserId === 'number' ? recipientUserId : parseInt(recipientUserId, 10);
  
  // Ensure message is a string (required field)
  const messageStr = message ? String(message) : '';
  
  const notification = {
    userId: userId,
    senderUserId: options.senderUserId ? (typeof options.senderUserId === 'number' ? options.senderUserId : parseInt(options.senderUserId, 10)) : null,
    ispId: options.ispId ? (typeof options.ispId === 'number' ? options.ispId : parseInt(options.ispId, 10)) : null,
    type: String(type),
    title: title ? String(title) : null,
    message: messageStr,
    payload: payload || null,
    entityType: options.entityType ? String(options.entityType) : null,
    entityId: options.entityId ? (typeof options.entityId === 'number' ? options.entityId : parseInt(options.entityId, 10)) : null,
    isRead: false,
    priority: options.priority === true,
    sentAt: new Date(),
    response: null
  };
  
  const result = await collection.insertOne(notification);
  return result.insertedId;
}

/**
 * Notify all ISP users (owners and staff)
 */
async function notifyIspUsers(ispId, type, title, message, payload = null, options = {}) {
  // Get all ISP users (owners and staff) for this ISP
  // Find ISP contact email domain and match user emails
  const [isp] = await pool.query('SELECT contact_email FROM isps WHERE id = ?', [ispId]);
  
  let users = [];
  if (isp.length > 0) {
    const emailDomain = isp[0].contact_email.split('@')[1];
    [users] = await pool.query(
      `SELECT id FROM users 
       WHERE role IN ('ISP_OWNER', 'ISP_STAFF')
       AND email LIKE ?`,
      [`%@${emailDomain}`]
    );
  }
  
  const notificationIds = [];
  
  for (const user of users) {
    const id = await notifyUser(
      user.id,
      type,
      title,
      message,
      payload,
      { ...options, ispId }
    );
    notificationIds.push(id);
  }
  
  return notificationIds;
}

/**
 * List notifications for a user
 */
async function listNotifications(recipientUserId, filters = {}) {
  const collection = await getCollection('notifications');
  
  const query = { userId: recipientUserId };
  
  if (filters.isRead !== undefined) {
    query.isRead = filters.isRead;
  }
  
  if (filters.type) {
    query.type = filters.type;
  }
  
  if (filters.priority !== undefined) {
    query.priority = filters.priority;
  }
  
  const options = {
    sort: { sentAt: -1 }
  };
  
  if (filters.limit) {
    options.limit = filters.limit;
  }
  
  const cursor = collection.find(query, options);
  const notifications = await cursor.toArray();
  
  return notifications;
}

/**
 * Mark notification as read
 */
async function markRead(notificationId, recipientUserId) {
  const collection = await getCollection('notifications');
  
  const result = await collection.updateOne(
    { _id: notificationId, userId: recipientUserId },
    { $set: { isRead: true } }
  );
  
  return result.modifiedCount > 0;
}

/**
 * Mark all notifications as read for a user
 */
async function markAllRead(recipientUserId) {
  const collection = await getCollection('notifications');
  
  const result = await collection.updateMany(
    { userId: recipientUserId, isRead: false },
    { $set: { isRead: true } }
  );
  
  return result.modifiedCount;
}

/**
 * Get notification by ID
 */
async function getNotificationById(notificationId) {
  const collection = await getCollection('notifications');
  return await collection.findOne({ _id: notificationId });
}

/**
 * Delete a notification
 */
async function deleteNotification(notificationId, recipientUserId) {
  const collection = await getCollection('notifications');
  
  const result = await collection.deleteOne(
    { _id: notificationId, userId: recipientUserId }
  );
  
  return result.deletedCount > 0;
}

module.exports = {
  notifyUser,
  notifyIspUsers,
  listNotifications,
  markRead,
  markAllRead,
  getNotificationById,
  deleteNotification
};


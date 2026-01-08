// Internet Service Provider Management System
// MongoDB Operations Script
// Includes: CRUD operations and Aggregations

// Switch to the database
use('internet_app');

print('=== MongoDB Operations Pack ===\n');

// ============================================================================
// CRUD OPERATIONS
// ============================================================================

print('=== A) CRUD OPERATIONS ===\n');

// A1) Insert notification
// Create a new notification for a user
print('A1) Insert Notification:');
const newNotification = {
    userId: 13, // Replace with actual user ID
    type: 'PAYMENT_DUE',
    message: 'Your invoice #INV-000013 is due soon. Please make a payment to avoid service interruption.',
    isRead: false,
    sentAt: new Date(),
    response: null,
    metadata: {
        invoiceId: 1,
        amount: 49.99
    }
};

const insertResult = db.notifications.insertOne(newNotification);
print(`Inserted notification with ID: ${insertResult.insertedId}`);
printjson(newNotification);
print('');

// A2) Mark as read
// Update a notification to mark it as read
print('A2) Mark Notification as Read:');
const notificationId = insertResult.insertedId; // Use the ID from previous insert
const updateResult = db.notifications.updateOne(
    { _id: notificationId },
    { 
        $set: { 
            isRead: true 
        } 
    }
);
print(`Updated ${updateResult.modifiedCount} notification(s)`);
print(`Matched ${updateResult.matchedCount} notification(s)`);
print('');

// Alternative: Mark all unread notifications for a user as read
print('A2b) Mark All Unread Notifications for User as Read:');
const userId = 13; // Replace with actual user ID
const bulkUpdateResult = db.notifications.updateMany(
    { 
        userId: userId,
        isRead: false 
    },
    { 
        $set: { 
            isRead: true 
        } 
    }
);
print(`Updated ${bulkUpdateResult.modifiedCount} notification(s) for user ${userId}`);
print('');

// A3) List notifications for user sorted by date
// Get all notifications for a specific user, sorted by date (newest first)
print('A3) List Notifications for User (Sorted by Date):');
const userNotifications = db.notifications.find(
    { userId: userId }
).sort({ sentAt: -1 }).limit(10).toArray();

print(`Found ${userNotifications.length} notifications for user ${userId} (showing first 10):`);
userNotifications.forEach((notif, index) => {
    print(`\n${index + 1}. [${notif.type}] ${notif.message}`);
    print(`   Sent: ${notif.sentAt.toISOString()}, Read: ${notif.isRead}`);
});
print('');

// ============================================================================
// AGGREGATIONS
// ============================================================================

print('=== B) AGGREGATIONS ===\n');

// B1) Count unread per user
// Aggregate to count unread notifications for each user
print('B1) Count Unread Notifications Per User:');
const unreadCounts = db.notifications.aggregate([
    {
        $match: {
            isRead: false
        }
    },
    {
        $group: {
            _id: '$userId',
            unreadCount: { $sum: 1 }
        }
    },
    {
        $sort: { unreadCount: -1 }
    },
    {
        $limit: 10
    }
]).toArray();

print('Top 10 users with most unread notifications:');
unreadCounts.forEach((result, index) => {
    print(`${index + 1}. User ID ${result._id}: ${result.unreadCount} unread notifications`);
});
print('');

// B2) Group notifications by type per user
// Aggregate to group notifications by type for each user
print('B2) Group Notifications by Type Per User:');
const notificationsByType = db.notifications.aggregate([
    {
        $group: {
            _id: {
                userId: '$userId',
                type: '$type'
            },
            count: { $sum: 1 },
            unreadCount: {
                $sum: {
                    $cond: [{ $eq: ['$isRead', false] }, 1, 0]
                }
            }
        }
    },
    {
        $group: {
            _id: '$_id.userId',
            notifications: {
                $push: {
                    type: '$_id.type',
                    totalCount: '$count',
                    unreadCount: '$unreadCount'
                }
            },
            totalNotifications: { $sum: '$count' }
        }
    },
    {
        $sort: { totalNotifications: -1 }
    },
    {
        $limit: 5
    }
]).toArray();

print('Top 5 users with notification breakdown by type:');
notificationsByType.forEach((result, index) => {
    print(`\n${index + 1}. User ID ${result._id} (Total: ${result.totalNotifications}):`);
    result.notifications.forEach(notif => {
        print(`   - ${notif.type}: ${notif.totalCount} total (${notif.unreadCount} unread)`);
    });
});
print('');

// ============================================================================
// ADDITIONAL USEFUL OPERATIONS
// ============================================================================

print('=== C) ADDITIONAL OPERATIONS ===\n');

// C1) Get unread notification count for a specific user
print('C1) Get Unread Count for Specific User:');
const specificUserId = 13;
const unreadCount = db.notifications.countDocuments({
    userId: specificUserId,
    isRead: false
});
print(`User ${specificUserId} has ${unreadCount} unread notifications`);
print('');

// C2) Get notifications by type
print('C2) Get Notifications by Type:');
const paymentDueNotifications = db.notifications.find({
    type: 'PAYMENT_DUE',
    isRead: false
}).sort({ sentAt: -1 }).limit(5).toArray();

print(`Found ${paymentDueNotifications.length} unread PAYMENT_DUE notifications (showing first 5):`);
paymentDueNotifications.forEach((notif, index) => {
    print(`${index + 1}. User ${notif.userId}: ${notif.message}`);
});
print('');

// C3) Get recent notifications (last 24 hours)
print('C3) Get Recent Notifications (Last 24 Hours):');
const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
const recentNotifications = db.notifications.find({
    sentAt: { $gte: oneDayAgo }
}).sort({ sentAt: -1 }).limit(10).toArray();

print(`Found ${recentNotifications.length} notifications in the last 24 hours (showing first 10):`);
recentNotifications.forEach((notif, index) => {
    print(`${index + 1}. [${notif.type}] User ${notif.userId} - ${notif.sentAt.toISOString()}`);
});
print('');

// C4) Aggregate notifications by type (overall statistics)
print('C4) Overall Notification Statistics by Type:');
const overallStats = db.notifications.aggregate([
    {
        $group: {
            _id: '$type',
            totalCount: { $sum: 1 },
            readCount: {
                $sum: {
                    $cond: [{ $eq: ['$isRead', true] }, 1, 0]
                }
            },
            unreadCount: {
                $sum: {
                    $cond: [{ $eq: ['$isRead', false] }, 1, 0]
                }
            }
        }
    },
    {
        $sort: { totalCount: -1 }
    }
]).toArray();

print('Overall notification statistics:');
overallStats.forEach(stat => {
    const readPercentage = ((stat.readCount / stat.totalCount) * 100).toFixed(1);
    print(`\n${stat._id}:`);
    print(`  Total: ${stat.totalCount}`);
    print(`  Read: ${stat.readCount} (${readPercentage}%)`);
    print(`  Unread: ${stat.unreadCount}`);
});
print('');

// C5) Get users with most notifications
print('C5) Users with Most Notifications:');
const topUsers = db.notifications.aggregate([
    {
        $group: {
            _id: '$userId',
            totalCount: { $sum: 1 },
            unreadCount: {
                $sum: {
                    $cond: [{ $eq: ['$isRead', false] }, 1, 0]
                }
            }
        }
    },
    {
        $sort: { totalCount: -1 }
    },
    {
        $limit: 10
    }
]).toArray();

print('Top 10 users by notification count:');
topUsers.forEach((user, index) => {
    print(`${index + 1}. User ID ${user._id}: ${user.totalCount} total (${user.unreadCount} unread)`);
});
print('');

// C6) Get notifications with responses
print('C6) Notifications with User Responses:');
const notificationsWithResponses = db.notifications.find({
    response: { $exists: true, $ne: null }
}).sort({ sentAt: -1 }).limit(5).toArray();

print(`Found ${notificationsWithResponses.length} notifications with responses (showing first 5):`);
notificationsWithResponses.forEach((notif, index) => {
    print(`${index + 1}. User ${notif.userId} [${notif.type}]:`);
    print(`   Message: ${notif.message}`);
    print(`   Response: ${notif.response}`);
});
print('');

// C7) Average notifications per user
print('C7) Average Notifications Per User:');
const avgStats = db.notifications.aggregate([
    {
        $group: {
            _id: '$userId',
            count: { $sum: 1 }
        }
    },
    {
        $group: {
            _id: null,
            avgNotifications: { $avg: '$count' },
            minNotifications: { $min: '$count' },
            maxNotifications: { $max: '$count' },
            totalUsers: { $sum: 1 }
        }
    }
]).toArray();

if (avgStats.length > 0) {
    const stats = avgStats[0];
    print(`Total users with notifications: ${stats.totalUsers}`);
    print(`Average notifications per user: ${stats.avgNotifications.toFixed(2)}`);
    print(`Minimum notifications: ${stats.minNotifications}`);
    print(`Maximum notifications: ${stats.maxNotifications}`);
}
print('');

print('=== Operations Pack Complete ===\n');

// ============================================================================
// RENEWAL FEE LOGS OPERATIONS
// ============================================================================

print('=== Renewal Fee Logs Operations ===\n');

// D1) Get Renewal Fee History for an ISP
print('D1) Get Renewal Fee History for ISP ID 1:');
const ispHistory = db.renewal_fee_logs.find({ ispId: 1 })
    .sort({ month: -1 })
    .limit(12)
    .toArray();

if (ispHistory.length > 0) {
    print(`Found ${ispHistory.length} months of history for ISP 1:`);
    ispHistory.forEach((log, index) => {
        print(`  ${index + 1}. ${log.month}: ${log.renewalCount} renewals = $${log.totalFees.toFixed(2)}`);
    });
} else {
    print('No history found for ISP 1');
}
print('');

// D2) Monthly Summary of All ISPs
print('D2) Monthly Renewal Fee Summary (Last 12 Months):');
const monthlySummary = db.renewal_fee_logs.aggregate([
    {
        $group: {
            _id: '$month',
            totalISPs: { $sum: 1 },
            totalRenewals: { $sum: '$renewalCount' },
            totalFees: { $sum: '$totalFees' },
            avgFeesPerISP: { $avg: '$totalFees' }
        }
    },
    {
        $sort: { _id: -1 }
    },
    {
        $limit: 12
    }
]).toArray();

monthlySummary.forEach(month => {
    print(`\n${month._id}:`);
    print(`  ISPs with renewals: ${month.totalISPs}`);
    print(`  Total renewals: ${month.totalRenewals}`);
    print(`  Total fees: $${month.totalFees.toFixed(2)}`);
    print(`  Avg fees per ISP: $${month.avgFeesPerISP.toFixed(2)}`);
});
print('');

// D3) Top ISPs by Total Renewal Fees
print('D3) Top 5 ISPs by Total Renewal Fees (All Time):');
const topISPs = db.renewal_fee_logs.aggregate([
    {
        $group: {
            _id: {
                ispId: '$ispId',
                ispName: '$ispName'
            },
            totalMonths: { $sum: 1 },
            totalRenewals: { $sum: '$renewalCount' },
            totalFees: { $sum: '$totalFees' },
            avgMonthlyFees: { $avg: '$totalFees' },
            maxMonthlyFees: { $max: '$totalFees' }
        }
    },
    {
        $sort: { totalFees: -1 }
    },
    {
        $limit: 5
    }
]).toArray();

topISPs.forEach((isp, index) => {
    print(`\n${index + 1}. ${isp._id.ispName} (ID: ${isp._id.ispId}):`);
    print(`   Months tracked: ${isp.totalMonths}`);
    print(`   Total renewals: ${isp.totalRenewals}`);
    print(`   Total fees: $${isp.totalFees.toFixed(2)}`);
    print(`   Avg monthly fees: $${isp.avgMonthlyFees.toFixed(2)}`);
    print(`   Max monthly fees: $${isp.maxMonthlyFees.toFixed(2)}`);
});
print('');

// D4) Recent Renewal Fee Logs
print('D4) Recent Renewal Fee Logs (Last 10):');
const recentLogs = db.renewal_fee_logs.find()
    .sort({ recordedAt: -1 })
    .limit(10)
    .toArray();

recentLogs.forEach((log, index) => {
    print(`${index + 1}. ${log.ispName} - ${log.month}: ${log.renewalCount} renewals = $${log.totalFees.toFixed(2)} (Recorded: ${log.recordedAt.toISOString().split('T')[0]})`);
});
print('');

print('=== Renewal Fee Logs Operations Complete ===\n');

// ============================================================================
// SERVICE REQUEST NOTIFICATIONS OPERATIONS
// ============================================================================

print('=== Service Request Notifications Operations ===\n');

// E1) Create notification for service request
print('E1) Create notification linked to service request:');
const serviceRequestNotification = {
    userId: 2,  // ISP staff member (recipient)
    senderUserId: 13,  // Customer who created the request
    ispId: 1,
    type: 'SERVICE_REQUEST',
    title: 'New Service Request: Add Days',
    message: 'Customer requested 7 additional days of service',
    payload: {
        requestId: 1,
        requestType: 'ADD_DAYS',
        daysRequested: 7,
        quoteAmount: 5.25,
        customerName: 'James Smith',
        bundleName: 'Basic Plan'
    },
    entityType: 'SERVICE_REQUEST',
    entityId: 1,
    isRead: false,
    priority: true,
    sentAt: new Date(),
    response: null
};

try {
    const result = db.notifications.insertOne(serviceRequestNotification);
    print(`✅ Inserted notification with ID: ${result.insertedId}`);
    print(JSON.stringify(serviceRequestNotification, null, 2));
} catch (e) {
    print('⚠️  Error: ' + e.message);
}
print('');

// E2) Get notifications for service requests
print('E2) Get notifications linked to service requests:');
const serviceRequestNotifications = db.notifications.find({
    entityType: 'SERVICE_REQUEST',
    isRead: false
})
    .sort({ sentAt: -1 })
    .limit(10)
    .toArray();

if (serviceRequestNotifications.length > 0) {
    print(`Found ${serviceRequestNotifications.length} unread service request notifications:`);
    serviceRequestNotifications.forEach((notif, index) => {
        print(`\n${index + 1}. ${notif.title || notif.type}`);
        print(`   From: User ${notif.senderUserId}, To: User ${notif.userId}`);
        print(`   Priority: ${notif.priority ? 'Yes' : 'No'}`);
        if (notif.payload) {
            print(`   Request Type: ${notif.payload.requestType}`);
            print(`   Quote: $${notif.payload.quoteAmount || 0}`);
        }
        print(`   Sent: ${notif.sentAt.toISOString().split('T')[0]}`);
    });
} else {
    print('No unread service request notifications found');
}
print('');

// E3) Get priority notifications for ISP
print('E3) Get priority notifications for ISP ID 1:');
const priorityNotifications = db.notifications.find({
    ispId: 1,
    priority: true,
    isRead: false
})
    .sort({ sentAt: -1 })
    .limit(10)
    .toArray();

if (priorityNotifications.length > 0) {
    print(`Found ${priorityNotifications.length} priority notifications:`);
    priorityNotifications.forEach((notif, index) => {
        print(`${index + 1}. [${notif.type}] ${notif.title || notif.message}`);
    });
} else {
    print('No priority notifications found');
}
print('');

// E4) Mark service request notification as read with response
print('E4) Mark service request notification as read and add response:');
const updateResult2 = db.notifications.updateOne(
    { entityType: 'SERVICE_REQUEST', entityId: 1, userId: 2 },
    {
        $set: {
            isRead: true,
            response: 'Request approved. Processing...'
        }
    }
);
print(`Updated ${updateResult2.modifiedCount} notification(s)`);
print('');

print('=== Service Request Notifications Operations Complete ===');


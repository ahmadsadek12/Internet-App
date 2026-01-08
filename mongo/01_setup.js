// Internet Service Provider Management System
// MongoDB Setup Script
// Creates collections and indexes

// Switch to the database
use('internet_app');

// ============================================================================
// NOTIFICATIONS COLLECTION (Required)
// ============================================================================

// Create notifications collection (if it doesn't exist)
try {
    db.createCollection('notifications', {
        validator: {
            $jsonSchema: {
                bsonType: 'object',
                required: ['userId', 'type', 'message', 'isRead', 'sentAt'],
                properties: {
                    userId: {
                        bsonType: ['long', 'int'],
                        description: 'References SQL users.id (recipient) - must be a number'
                    },
                    senderUserId: {
                        bsonType: ['long', 'int', 'null'],
                        description: 'References SQL users.id (who created it) - optional'
                    },
                    ispId: {
                        bsonType: ['long', 'int', 'null'],
                        description: 'References SQL isps.id - for filtering - optional'
                    },
                    type: {
                        bsonType: 'string',
                        enum: ['PAYMENT_DUE', 'PAYMENT_RECEIVED', 'BUNDLE_CHANGED', 'SYSTEM', 'TICKET_UPDATE', 'SERVICE_REQUEST'],
                        description: 'Notification type - must be one of the enum values'
                    },
                    title: {
                        bsonType: ['string', 'null'],
                        description: 'Notification title - optional'
                    },
                    message: {
                        bsonType: 'string',
                        description: 'Notification message - must be a string'
                    },
                    payload: {
                        bsonType: ['object', 'null'],
                        description: 'Object snapshot: request details, amounts, bundle names - optional'
                    },
                    entityType: {
                        bsonType: ['string', 'null'],
                        description: 'Entity type (e.g., "SERVICE_REQUEST") - optional'
                    },
                    entityId: {
                        bsonType: ['long', 'int', 'null'],
                        description: 'References SQL entity ID (e.g., service_requests.id) - optional'
                    },
                    isRead: {
                        bsonType: 'bool',
                        description: 'Read status - must be a boolean'
                    },
                    priority: {
                        bsonType: ['bool', 'null'],
                        description: 'Priority flag - optional, defaults to false'
                    },
                    sentAt: {
                        bsonType: 'date',
                        description: 'Timestamp when notification was sent - must be a date'
                    },
                    response: {
                        bsonType: ['string', 'null'],
                        description: 'Optional response to notification (admin/ISP reply text)'
                    },
                    metadata: {
                        bsonType: ['object', 'null'],
                        description: 'Optional additional metadata (legacy field)'
                    }
                }
            }
        }
    });
    print('Created notifications collection');
} catch (e) {
    if (e.code === 48) {
        print('Notifications collection already exists, skipping creation');
        // Update validator for existing collection
        try {
            db.runCommand({
                collMod: 'notifications',
                validator: {
                    $jsonSchema: {
                        bsonType: 'object',
                        required: ['userId', 'type', 'message', 'isRead', 'sentAt'],
                        properties: {
                            userId: {
                                bsonType: ['long', 'int'],
                                description: 'References SQL users.id (recipient) - must be a number'
                            },
                            senderUserId: {
                                bsonType: ['long', 'int', 'null'],
                                description: 'References SQL users.id (who created it) - optional'
                            },
                            ispId: {
                                bsonType: ['long', 'int', 'null'],
                                description: 'References SQL isps.id - for filtering - optional'
                            },
                            type: {
                                bsonType: 'string',
                                enum: ['PAYMENT_DUE', 'PAYMENT_RECEIVED', 'BUNDLE_CHANGED', 'SYSTEM', 'TICKET_UPDATE', 'SERVICE_REQUEST'],
                                description: 'Notification type - must be one of the enum values'
                            },
                            title: {
                                bsonType: ['string', 'null'],
                                description: 'Notification title - optional'
                            },
                            message: {
                                bsonType: 'string',
                                description: 'Notification message - must be a string'
                            },
                            payload: {
                                bsonType: ['object', 'null'],
                                description: 'Object snapshot: request details, amounts, bundle names - optional'
                            },
                            entityType: {
                                bsonType: ['string', 'null'],
                                description: 'Entity type (e.g., "SERVICE_REQUEST") - optional'
                            },
                            entityId: {
                                bsonType: ['long', 'int', 'null'],
                                description: 'References SQL entity ID (e.g., service_requests.id) - optional'
                            },
                            isRead: {
                                bsonType: 'bool',
                                description: 'Read status - must be a boolean'
                            },
                            priority: {
                                bsonType: ['bool', 'null'],
                                description: 'Priority flag - optional, defaults to false'
                            },
                            sentAt: {
                                bsonType: 'date',
                                description: 'Timestamp when notification was sent - must be a date'
                            },
                            response: {
                                bsonType: ['string', 'null'],
                                description: 'Optional response to notification (admin/ISP reply text)'
                            },
                            metadata: {
                                bsonType: ['object', 'null'],
                                description: 'Optional additional metadata (legacy field)'
                            }
                        }
                    }
                }
            });
            print('Updated notifications collection validator');
        } catch (updateError) {
            print('Warning: Could not update notifications validator: ' + updateError.message);
        }
    } else {
        throw e;
    }
}

// Create indexes for notifications collection
// Index 1: userId + sentAt (for listing user notifications by date)
try {
    db.notifications.createIndex(
        { userId: 1, sentAt: -1 },
        { name: 'idx_userId_sentAt' }
    );
    print('Created index: idx_userId_sentAt');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_userId_sentAt already exists');
    } else {
        print('Error creating idx_userId_sentAt: ' + e.message);
    }
}

// Index 2: userId + isRead (for counting unread notifications)
try {
    db.notifications.createIndex(
        { userId: 1, isRead: 1 },
        { name: 'idx_userId_isRead' }
    );
    print('Created index: idx_userId_isRead');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_userId_isRead already exists');
    } else {
        print('Error creating idx_userId_isRead: ' + e.message);
    }
}

// Index 3: type (optional, for filtering by type)
try {
    db.notifications.createIndex(
        { type: 1 },
        { name: 'idx_type' }
    );
    print('Created index: idx_type');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_type already exists');
    } else {
        print('Error creating idx_type: ' + e.message);
    }
}

// Index 4: ispId + priority + sentAt (for ISP filtering by priority)
try {
    db.notifications.createIndex(
        { ispId: 1, priority: 1, sentAt: -1 },
        { name: 'idx_ispId_priority_sentAt' }
    );
    print('Created index: idx_ispId_priority_sentAt');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_ispId_priority_sentAt already exists');
    } else {
        print('Error creating idx_ispId_priority_sentAt: ' + e.message);
    }
}

// Index 5: entityType + entityId (for linking to SQL entities)
try {
    db.notifications.createIndex(
        { entityType: 1, entityId: 1 },
        { name: 'idx_entityType_entityId' }
    );
    print('Created index: idx_entityType_entityId');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_entityType_entityId already exists');
    } else {
        print('Error creating idx_entityType_entityId: ' + e.message);
    }
}

// ============================================================================
// TICKETS COLLECTION (Optional but Recommended)
// ============================================================================

// Create tickets collection
try {
    db.createCollection('tickets', {
    validator: {
        $jsonSchema: {
            bsonType: 'object',
            required: ['userId', 'ispId', 'subject', 'description', 'status', 'priority', 'createdAt'],
            properties: {
                userId: {
                    bsonType: 'long',
                    description: 'References SQL users.id'
                },
                ispId: {
                    bsonType: 'long',
                    description: 'References SQL isps.id'
                },
                subject: {
                    bsonType: 'string',
                    description: 'Ticket subject'
                },
                description: {
                    bsonType: 'string',
                    description: 'Ticket description'
                },
                status: {
                    bsonType: 'string',
                    enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
                    description: 'Ticket status'
                },
                priority: {
                    bsonType: 'string',
                    enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
                    description: 'Ticket priority'
                },
                createdAt: {
                    bsonType: 'date',
                    description: 'Ticket creation timestamp'
                },
                updatedAt: {
                    bsonType: 'date',
                    description: 'Last update timestamp'
                },
                resolvedAt: {
                    bsonType: ['date', 'null'],
                    description: 'Resolution timestamp'
                },
                assignedTo: {
                    bsonType: ['long', 'null'],
                    description: 'References SQL users.id (staff member)'
                },
                messages: {
                    bsonType: 'array',
                    description: 'Array of message objects'
                }
            }
        }
    }
    });
    print('Created tickets collection');
} catch (e) {
    if (e.code === 48) {
        print('Tickets collection already exists, skipping creation');
    } else {
        print('Error creating tickets collection: ' + e.message);
    }
}

// Create indexes for tickets collection
try {
    db.tickets.createIndex(
        { userId: 1, createdAt: -1 },
        { name: 'idx_userId_createdAt' }
    );
    print('Created index: idx_userId_createdAt');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_userId_createdAt already exists');
    } else if (e.code === 26) {
        print('Tickets collection does not exist, skipping indexes');
    } else {
        print('Error creating idx_userId_createdAt: ' + e.message);
    }
}

try {
    db.tickets.createIndex(
        { ispId: 1, status: 1 },
        { name: 'idx_ispId_status' }
    );
    print('Created index: idx_ispId_status');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_ispId_status already exists');
    } else if (e.code === 26) {
        // Collection doesn't exist, already handled above
    } else {
        print('Error creating idx_ispId_status: ' + e.message);
    }
}

try {
    db.tickets.createIndex(
        { status: 1, priority: 1 },
        { name: 'idx_status_priority' }
    );
    print('Created index: idx_status_priority');
} catch (e) {
    if (e.code === 85) {
        print('Index idx_status_priority already exists');
    } else if (e.code === 26) {
        // Collection doesn't exist, already handled above
    } else {
        print('Error creating idx_status_priority: ' + e.message);
    }
}


// ============================================================================
// VERIFY SETUP
// ============================================================================

print('\n=== Collection Setup Complete ===');

print('\n=== Indexes Created ===');
print('\nNotifications indexes:');
db.notifications.getIndexes().forEach(function(index) {
    print('  - ' + index.name + ': ' + JSON.stringify(index.key));
});

try {
    print('\nTickets indexes:');
    db.tickets.getIndexes().forEach(function(index) {
        print('  - ' + index.name + ': ' + JSON.stringify(index.key));
    });
} catch (e) {
    print('\nTickets collection does not exist');
}

print('\n=== Setup Verification Complete ===');


// Check auth on page load
const user = checkAuth();
if (user && user.role !== 'CUSTOMER') {
    window.location.href = '/';
}

// Display user info
if (user) {
    document.getElementById('user-info').textContent = `${user.firstName} ${user.lastName}`;
    document.getElementById('customer-name').textContent = user.firstName;
}

let customerData = null;
let currentSubscription = null;
let allSubscriptions = [];
let allInvoices = [];
let availableBundles = [];

// Load all customer data
async function loadAllData() {
    try {
        // Load customer profile
        customerData = await api.getMe();

        // Load current subscription
        currentSubscription = await api.getCurrentSubscription();

        // Load all subscriptions
        allSubscriptions = await api.getSubscriptions();

        // Load all invoices
        allInvoices = await api.getInvoices();

        // Display all sections
        displayStats();
        displayCurrentSubscription();
        displaySubscriptionsTimeline();
        displayInvoices();
        loadNotificationCount();
        loadTickets();
    } catch (error) {
        console.error('Error loading customer data:', error);
        document.getElementById('error-message').textContent = 'Failed to load data: ' + error.message;
        document.getElementById('error-message').style.display = 'block';
    }
}

// Display stats
function displayStats() {
    const statsGrid = document.getElementById('stats-grid');

    // Get subscription end date
    let subscriptionEnd = '--';
    if (currentSubscription && currentSubscription.end_date) {
        const endDate = new Date(currentSubscription.end_date);
        subscriptionEnd = endDate.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
        });
    }

    // Calculate total due (sum of unpaid invoices)
    const totalDue = allInvoices
        .filter(inv => inv.status === 'due')
        .reduce((sum, inv) => sum + parseFloat(inv.amount_due || 0), 0);

    // Count unpaid invoices
    const unpaidCount = allInvoices.filter(inv => inv.status === 'due').length;

    // Member since
    const memberSince = customerData && customerData.created_at
        ? new Date(customerData.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
        : '--';

    // Update stats
    document.getElementById('subscription-end').textContent = subscriptionEnd;
    document.getElementById('total-spent').textContent = `$${totalDue.toFixed(2)}`;
    document.getElementById('unpaid-count').textContent = unpaidCount;
    document.getElementById('member-since').textContent = memberSince;

    statsGrid.style.display = 'grid';
}

// Display current subscription
function displayCurrentSubscription() {
    const card = document.getElementById('subscription-card');
    const details = document.getElementById('subscription-details');
    const statusBadge = document.getElementById('subscription-status');

    if (!currentSubscription) {
        details.innerHTML = '<p style="color: #64748b;">No active subscription. Please contact your ISP to activate a plan.</p>';
        statusBadge.textContent = 'INACTIVE';
        statusBadge.className = 'badge badge-danger';
        card.style.display = 'block';
        return;
    }

    const startDate = new Date(currentSubscription.start_date);
    const endDate = new Date(currentSubscription.end_date);
    const today = new Date();
    const daysLeft = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));

    details.innerHTML = `
        <div class="detail-item">
            <div class="detail-label">Bundle</div>
            <div class="detail-value">${currentSubscription.bundle_name || 'N/A'}</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">Download Speed</div>
            <div class="detail-value">${currentSubscription.download_speed_mbps || '--'} Mbps</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">Upload Speed</div>
            <div class="detail-value">${currentSubscription.upload_speed_mbps || '--'} Mbps</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">Monthly Price</div>
            <div class="detail-value">$${parseFloat(currentSubscription.monthly_price || 0).toFixed(2)}</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">Data Cap</div>
            <div class="detail-value">${currentSubscription.data_cap_gb ? currentSubscription.data_cap_gb + ' GB' : 'Unlimited'}</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">Start Date</div>
            <div class="detail-value">${startDate.toLocaleDateString()}</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">End Date</div>
            <div class="detail-value">${endDate.toLocaleDateString()}</div>
        </div>
        <div class="detail-item">
            <div class="detail-label">Days Left</div>
            <div class="detail-value" style="color: ${daysLeft < 7 ? '#dc2626' : '#059669'}">${daysLeft > 0 ? daysLeft : 0}</div>
        </div>
    `;

    statusBadge.textContent = currentSubscription.status;
    statusBadge.className = `badge badge-${currentSubscription.status === 'ACTIVE' ? 'success' : 'warning'}`;

    card.style.display = 'block';
}

// Display subscriptions timeline
function displaySubscriptionsTimeline() {
    const container = document.getElementById('subscriptions-timeline');

    if (!allSubscriptions || allSubscriptions.length === 0) {
        container.innerHTML = '<p style="color: #64748b;">No subscription history</p>';
        return;
    }

    const today = new Date();

    const timelineHTML = allSubscriptions.map(sub => {
        const startDate = new Date(sub.start_date);
        const endDate = new Date(sub.end_date);
        const isCurrent = today >= startDate && today <= endDate && sub.status === 'ACTIVE';
        const isFuture = startDate > today && sub.status === 'ACTIVE';
        const isPast = endDate < today || sub.status !== 'ACTIVE';

        let periodBadge = '';
        if (isCurrent) {
            periodBadge = '<span class="info-badge info-badge-current">Current</span>';
        } else if (isFuture) {
            periodBadge = '<span class="info-badge info-badge-future">Future</span>';
        } else {
            periodBadge = '<span class="info-badge info-badge-past">Past</span>';
        }

        return `
            <div class="timeline-item">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                    <strong style="font-size: 1.125rem;">${sub.bundle_name}</strong>
                    ${periodBadge}
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; color: #64748b;">
                    <div>
                        <div style="font-size: 0.875rem;">Period</div>
                        <div style="font-weight: 600; color: #1e293b;">${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}</div>
                    </div>
                    <div>
                        <div style="font-size: 0.875rem;">Status</div>
                        <div><span class="badge badge-${sub.status === 'ACTIVE' ? 'success' : 'secondary'}">${sub.status}</span></div>
                    </div>
                    <div>
                        <div style="font-size: 0.875rem;">Price</div>
                        <div style="font-weight: 600; color: #1e293b;">$${parseFloat(sub.monthly_price || 0).toFixed(2)}/mo</div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `<div class="timeline">${timelineHTML}</div>`;
}

// Display invoices
function displayInvoices() {
    const tbody = document.getElementById('invoices-tbody');

    if (!allInvoices || allInvoices.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #64748b;">No invoices found</td></tr>';
        return;
    }

    tbody.innerHTML = allInvoices.map(inv => {
        const issueDate = new Date(inv.issue_date);
        const dueDate = new Date(inv.due_date);
        const paidDate = inv.paid_date ? new Date(inv.paid_date) : null;

        return `
            <tr>
                <td>${inv.invoice_number}</td>
                <td>${inv.reason_for_invoice}</td>
                <td>$${parseFloat(inv.amount_due || 0).toFixed(2)}</td>
                <td>${issueDate.toLocaleDateString()}</td>
                <td>${dueDate.toLocaleDateString()}</td>
                <td>${paidDate ? paidDate.toLocaleDateString() : 'Not Paid'}</td>
                <td><span class="badge badge-${inv.status === 'paid' ? 'success' : 'warning'}">${inv.status}</span></td>
            </tr>
        `;
    }).join('');
}

// Load notification count
async function loadNotificationCount() {
    try {
        const notifications = await api.getCustomerNotifications({ isRead: false, limit: 100 });
        const unreadCount = notifications.filter(n => !n.isRead).length;

        const badge = document.getElementById('notification-badge');
        if (unreadCount > 0) {
            badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }
    } catch (error) {
        console.error('Error loading notification count:', error);
    }
}

// Show notifications modal
async function showNotifications() {
    const modal = document.getElementById('notifications-modal');
    const list = document.getElementById('notifications-list');

    modal.style.display = 'block';
    list.innerHTML = '<div class="loading">Loading notifications...</div>';

    try {
        const notifications = await api.getCustomerNotifications({ limit: 50 });
        
        if (notifications.length === 0) {
            list.innerHTML = '<p style="text-align: center; color: #64748b; padding: 20px;">No notifications</p>';
        } else {
            list.innerHTML = notifications.map(notif => {
                const notificationId = notif._id ? (notif._id.toString ? notif._id.toString() : String(notif._id)) : notif._id;
                return `
                <div style="padding: 12px; border-bottom: 1px solid #e2e8f0; ${notif.isRead ? '' : 'background: #f1f5f9;'}">
                    <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 4px;">
                        <div style="font-weight: 600;">${notif.title || 'Notification'}</div>
                        <div style="display: flex; gap: 8px;">
                            ${!notif.isRead ? `<button onclick="markNotificationAsRead('${notificationId}')" style="padding: 4px 8px; font-size: 11px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">Mark Read</button>` : ''}
                            <button onclick="deleteNotification('${notificationId}')" style="padding: 4px 8px; font-size: 11px; background: #ef4444; color: white; border: none; border-radius: 4px; cursor: pointer;">Delete</button>
                        </div>
                    </div>
                    <div style="color: #64748b; font-size: 14px; margin-bottom: 4px;">${notif.message}</div>
                    <div style="color: #94a3b8; font-size: 12px;">${new Date(notif.sentAt).toLocaleString()}</div>
                </div>
            `;
            }).join('');
        }
    } catch (error) {
        list.innerHTML = `<p style="color: red; padding: 20px;">Error loading notifications: ${error.message}</p>`;
    }
}

// Mark notification as read
async function markNotificationAsRead(notificationId) {
    try {
        await api.markCustomerNotificationAsRead(notificationId);
        showNotifications(); // Reload notifications
        loadNotificationCount(); // Update badge
    } catch (error) {
        alert('Error marking notification as read: ' + error.message);
    }
}

// Delete notification
async function deleteNotification(notificationId) {
    if (!confirm('Are you sure you want to delete this notification?')) {
        return;
    }
    
    try {
        await api.deleteCustomerNotification(notificationId);
        showNotifications(); // Reload notifications
        loadNotificationCount(); // Update badge
    } catch (error) {
        alert('Error deleting notification: ' + error.message);
    }
}

// Modal functions
function openModal(modalId) {
    document.getElementById(modalId).style.display = 'block';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

async function openRenewalModal() {
    openModal('renewal-modal');
    
    // Pre-fill dates based on current subscription
    if (currentSubscription) {
        const currentEndDate = new Date(currentSubscription.end_date);
        const startDate = new Date(currentEndDate);
        startDate.setDate(startDate.getDate() + 1); // Start day after current subscription ends
        
        // Default to 1 month from start date
        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + 1);
        
        // Format as YYYY-MM-DD
        document.getElementById('renewal-start-date').value = startDate.toISOString().split('T')[0];
        document.getElementById('renewal-end-date').value = endDate.toISOString().split('T')[0];
    }
}

async function openAddDaysModal() {
    openModal('add-days-modal');
}

async function openChangeBundleModal() {
    openModal('change-bundle-modal');
    // Load available bundles
    await loadAvailableBundles();
}

async function openReportModal() {
    openModal('report-modal');
}

// Load available bundles for change bundle modal
async function loadAvailableBundles() {
    try {
        const select = document.getElementById('new-bundle-select');
        select.innerHTML = '<option value="">Loading plans...</option>';

        const bundles = await api.getAvailableBundles();
        
        select.innerHTML = '<option value="">Select a plan...</option>';
        
        if (bundles.length === 0) {
            select.innerHTML += '<option value="">No plans available</option>';
        } else {
            bundles.forEach(bundle => {
                const option = document.createElement('option');
                option.value = bundle.id;
                option.textContent = `${bundle.name} - $${parseFloat(bundle.monthly_price || 0).toFixed(2)}/month`;
                select.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading bundles:', error);
        const select = document.getElementById('new-bundle-select');
        select.innerHTML = '<option value="">Error loading plans</option>';
    }
}

// Form submissions
document.getElementById('renewal-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!currentSubscription) {
        alert('No active subscription found. Please contact your ISP.');
        return;
    }

    const startDate = document.getElementById('renewal-start-date').value;
    const endDate = document.getElementById('renewal-end-date').value;
    const message = document.getElementById('renewal-message').value;

    // Validate dates
    if (!startDate || !endDate) {
        alert('Please select both start and end dates.');
        return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end <= start) {
        alert('End date must be after start date.');
        return;
    }

    try {
        await api.submitRenewalRequest({
            bundleId: currentSubscription.bundle_id,
            startDate: startDate,
            endDate: endDate
        });

        alert('Renewal request submitted successfully! Your ISP will review it shortly.');
        closeModal('renewal-modal');
        document.getElementById('renewal-form').reset();
        loadAllData(); // Reload to show updated data
    } catch (error) {
        alert('Error submitting renewal request: ' + error.message);
    }
});

document.getElementById('add-days-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const days = parseInt(document.getElementById('add-days-count').value);
    const message = document.getElementById('add-days-message').value;

    try {
        await api.submitAddDaysRequest({
            days,
            message
        });

        alert('Add days request submitted successfully! Your ISP will review it shortly.');
        closeModal('add-days-modal');
        document.getElementById('add-days-form').reset();
    } catch (error) {
        alert('Error submitting add days request: ' + error.message);
    }
});

document.getElementById('change-bundle-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const newBundleId = document.getElementById('new-bundle-select').value;
    const message = document.getElementById('change-bundle-message').value;

    if (!newBundleId) {
        alert('Please select a plan');
        return;
    }

    try {
        await api.submitBundleChangeRequest({
            newBundleId,
            message
        });

        alert('Plan change request submitted successfully! Your ISP will review it shortly.');
        closeModal('change-bundle-modal');
        document.getElementById('change-bundle-form').reset();
    } catch (error) {
        alert('Error submitting plan change request: ' + error.message);
    }
});

document.getElementById('report-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const type = document.getElementById('report-type').value;
    const message = document.getElementById('report-message').value;

    if (!type || !message) {
        alert('Please fill in all required fields.');
        return;
    }

    try {
        await api.submitMessage({
            category: 'REPORT',
            message: `[${type}] ${message}`
        });

        alert('Issue reported successfully! Your ISP will contact you soon.');
        closeModal('report-modal');
        document.getElementById('report-form').reset();
        loadAllData(); // Reload to show updated data
    } catch (error) {
        alert('Error submitting report: ' + error.message);
    }
});

// Ticket form submission
const ticketForm = document.getElementById('ticket-form');
if (ticketForm) {
    ticketForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const subject = document.getElementById('ticket-subject').value;
        const priority = document.getElementById('ticket-priority').value;
        const description = document.getElementById('ticket-description').value;
        
        try {
            await api.createTicket({
                subject,
                priority,
                description
            });
            
            alert('Ticket created successfully!');
            closeModal('ticket-modal');
            document.getElementById('ticket-form').reset();
            loadTickets(); // Reload tickets list
        } catch (error) {
            alert('Error creating ticket: ' + error.message);
        }
    });
}

// Close modals when clicking outside
window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.style.display = 'none';
    }
};

// Load tickets
async function loadTickets() {
    const container = document.getElementById('tickets-container');
    
    try {
        const tickets = await api.getTickets({ limit: 50 });
        
        if (tickets.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: #64748b; padding: 20px;">No tickets found. Create your first ticket to get support.</p>';
            return;
        }
        
        container.innerHTML = `
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Subject</th>
                            <th>Status</th>
                            <th>Priority</th>
                            <th>Created</th>
                            <th>Updated</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tickets.map(ticket => {
                            const ticketId = ticket._id ? (ticket._id.toString ? ticket._id.toString() : String(ticket._id)) : ticket._id;
                            const createdAt = new Date(ticket.createdAt);
                            const updatedAt = new Date(ticket.updatedAt);
                            const statusClass = {
                                'OPEN': 'badge-warning',
                                'IN_PROGRESS': 'badge-info',
                                'RESOLVED': 'badge-success',
                                'CLOSED': 'badge-secondary'
                            }[ticket.status] || 'badge-secondary';
                            const priorityClass = {
                                'LOW': 'badge-secondary',
                                'MEDIUM': 'badge-info',
                                'HIGH': 'badge-warning',
                                'URGENT': 'badge-danger'
                            }[ticket.priority] || 'badge-secondary';
                            
                            return `
                                <tr style="cursor: pointer;" onclick="viewTicket('${ticketId}')" title="Click to view">
                                    <td>${ticket.subject}</td>
                                    <td><span class="badge ${statusClass}">${ticket.status}</span></td>
                                    <td><span class="badge ${priorityClass}">${ticket.priority}</span></td>
                                    <td>${createdAt.toLocaleDateString()}</td>
                                    <td>${updatedAt.toLocaleDateString()}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    } catch (error) {
        console.error('Error loading tickets:', error);
        container.innerHTML = `<p style="color: red; padding: 20px;">Error loading tickets: ${error.message}</p>`;
    }
}

// Open create ticket modal
function openTicketModal() {
    openModal('ticket-modal');
    document.getElementById('ticket-form').reset();
}

// View ticket details
async function viewTicket(ticketId) {
    const modal = document.getElementById('ticket-detail-modal');
    const content = document.getElementById('ticket-detail-content');
    const subjectEl = document.getElementById('ticket-detail-subject');
    
    openModal('ticket-detail-modal');
    content.innerHTML = '<div class="loading">Loading ticket...</div>';
    
    try {
        const ticket = await api.getTicket(ticketId);
        
        subjectEl.textContent = ticket.subject;
        
        const createdAt = new Date(ticket.createdAt);
        const updatedAt = new Date(ticket.updatedAt);
        const statusClass = {
            'OPEN': 'badge-warning',
            'IN_PROGRESS': 'badge-info',
            'RESOLVED': 'badge-success',
            'CLOSED': 'badge-secondary'
        }[ticket.status] || 'badge-secondary';
        const priorityClass = {
            'LOW': 'badge-secondary',
            'MEDIUM': 'badge-info',
            'HIGH': 'badge-warning',
            'URGENT': 'badge-danger'
        }[ticket.priority] || 'badge-secondary';
        
        content.innerHTML = `
            <div style="margin-bottom: 1.5rem;">
                <div style="display: flex; gap: 1rem; margin-bottom: 1rem;">
                    <div>
                        <strong>Status:</strong> <span class="badge ${statusClass}">${ticket.status}</span>
                    </div>
                    <div>
                        <strong>Priority:</strong> <span class="badge ${priorityClass}">${ticket.priority}</span>
                    </div>
                    <div>
                        <strong>Created:</strong> ${createdAt.toLocaleString()}
                    </div>
                    <div>
                        <strong>Updated:</strong> ${updatedAt.toLocaleString()}
                    </div>
                </div>
                <div style="background: #f1f5f9; padding: 1rem; border-radius: 8px; margin-bottom: 1.5rem;">
                    <strong>Description:</strong>
                    <p style="margin-top: 0.5rem; white-space: pre-wrap;">${ticket.description}</p>
                </div>
                
                <div style="margin-bottom: 1.5rem;">
                    <h4>Messages/Responses</h4>
                    <div id="ticket-messages" style="margin-top: 1rem;">
                        ${ticket.messages && ticket.messages.length > 0 
                            ? ticket.messages.map(msg => {
                                const msgDate = new Date(msg.sentAt);
                                return `
                                    <div style="padding: 1rem; margin-bottom: 1rem; border-left: 4px solid ${msg.isCustomer ? '#667eea' : '#10b981'}; background: #f9fafb;">
                                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                                            <strong>${msg.isCustomer ? 'You' : 'Support'}</strong>
                                            <span style="color: #64748b; font-size: 0.875rem;">${msgDate.toLocaleString()}</span>
                                        </div>
                                        <p style="margin: 0; white-space: pre-wrap;">${msg.message}</p>
                                    </div>
                                `;
                            }).join('')
                            : '<p style="color: #64748b;">No messages yet.</p>'
                        }
                    </div>
                </div>
                
                ${ticket.status !== 'CLOSED' && ticket.status !== 'RESOLVED' ? `
                    <div style="border-top: 1px solid #e2e8f0; padding-top: 1.5rem;">
                        <h4>Add Response</h4>
                        <form id="ticket-message-form" onsubmit="addTicketMessage('${ticketId}'); return false;">
                            <div class="form-group" style="margin-bottom: 1rem;">
                                <textarea id="ticket-message-text" rows="4" required placeholder="Type your response here..."></textarea>
                            </div>
                            <div class="form-actions" style="display: flex; gap: 1rem; justify-content: flex-end;">
                                <button type="submit" class="btn btn-primary">Send Response</button>
                            </div>
                        </form>
                    </div>
                ` : ''}
            </div>
        `;
    } catch (error) {
        console.error('Error loading ticket:', error);
        content.innerHTML = `<p style="color: red; padding: 20px;">Error loading ticket: ${error.message}</p>`;
    }
}

// Add message to ticket
async function addTicketMessage(ticketId) {
    const messageText = document.getElementById('ticket-message-text').value;
    
    if (!messageText.trim()) {
        alert('Please enter a message');
        return;
    }
    
    try {
        await api.addTicketMessage(ticketId, messageText);
        document.getElementById('ticket-message-form').reset();
        // Reload ticket to show new message
        await viewTicket(ticketId);
    } catch (error) {
        alert('Error sending message: ' + error.message);
    }
}

// Load all data on page load
loadAllData();

// Refresh notification count every 30 seconds
setInterval(loadNotificationCount, 30000);

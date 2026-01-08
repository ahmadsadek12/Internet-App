// Check auth on page load
const user = checkAuth();
if (user && user.role !== 'ISP_OWNER' && user.role !== 'ISP_STAFF') {
    window.location.href = '/';
}

// Display user info
if (user) {
    document.getElementById('user-info').textContent = `${user.firstName} ${user.lastName}`;
}

// Load dashboard stats
async function loadDashboardStats() {
    try {
        const stats = await api.getDashboardStats();
        
        console.log('[loadDashboardStats] Received stats:', stats);
        
        const totalPayments = parseFloat(stats.totalPaymentsThisMonth || 0);
        const grossIncome = parseFloat(stats.grossIncomeThisMonth || 0);
        const growth = parseFloat(stats.growthThisMonth || 0);
        const totalPaid = parseFloat(stats.totalPaidThisMonth || 0);
        const paidIncreased = stats.paidIncreased || false;
        const paidChange = parseFloat(stats.paidChange || 0);
        const paidChangePercent = parseFloat(stats.paidChangePercent || 0);
        const expectedRevenue = parseFloat(stats.expectedRevenueThisMonth || 0);
        const totalAllTime = parseFloat(stats.totalPaymentsAllTime || 0);
        
        console.log('[loadDashboardStats] Values:', {
            totalPayments: totalPayments.toFixed(2),
            grossIncome: grossIncome.toFixed(2),
            growth: growth.toFixed(2),
            totalPaid: totalPaid.toFixed(2),
            paidIncreased: paidIncreased,
            expectedRevenue: expectedRevenue.toFixed(2),
            totalAllTime: totalAllTime.toFixed(2)
        });
        
        // Update stat cards
        document.getElementById('total-payments-month').textContent = `$${totalPayments.toFixed(2)}`;
        document.getElementById('gross-income-month').textContent = `$${grossIncome.toFixed(2)}`;
        
        // Growth with color
        const growthElement = document.getElementById('growth-month');
        growthElement.textContent = `${growth >= 0 ? '+' : ''}${growth.toFixed(2)}%`;
        growthElement.style.color = growth >= 0 ? '#10b981' : '#ef4444';
        
        // Total paid with change indicator
        document.getElementById('total-paid-month').textContent = `$${totalPaid.toFixed(2)}`;
        const changeIndicator = document.getElementById('paid-change-indicator');
        if (paidChange !== 0) {
            const changeText = `${paidIncreased ? '↑' : '↓'} $${Math.abs(paidChange).toFixed(2)} (${paidIncreased ? '+' : ''}${paidChangePercent.toFixed(2)}%)`;
            changeIndicator.textContent = changeText;
            changeIndicator.className = `stat-change ${paidIncreased ? 'increased' : 'decreased'}`;
        } else {
            changeIndicator.textContent = 'No change from last month';
            changeIndicator.className = 'stat-change neutral';
        }
        
        document.getElementById('expected-revenue-month').textContent = `$${expectedRevenue.toFixed(2)}`;
        document.getElementById('total-payments-all').textContent = `$${totalAllTime.toFixed(2)}`;
        
        // Customer counts
        const numberOfCustomers = parseInt(stats.numberOfCustomers || 0);
        const numberOfActiveCustomers = parseInt(stats.numberOfActiveCustomers || 0);
        const currentNumberOfRequests = parseInt(stats.currentNumberOfRequests || 0);
        document.getElementById('number-of-customers').textContent = numberOfCustomers;
        document.getElementById('number-of-active-customers').textContent = numberOfActiveCustomers;
        document.getElementById('current-number-of-requests').textContent = currentNumberOfRequests;
        
        document.getElementById('revenue-stats').style.display = 'grid';
    } catch (error) {
        console.error('Error loading dashboard stats:', error);
        document.getElementById('error-message').textContent = 'Failed to load dashboard stats: ' + error.message;
        document.getElementById('error-message').style.display = 'block';
    }
}

// Load notifications count
async function loadNotificationCount() {
    try {
        const notifications = await api.getIspNotifications({ isRead: false, limit: 100 });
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
        const notifications = await api.getIspNotifications({ limit: 50 });
        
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
        await api.markIspNotificationAsRead(notificationId);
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
        await api.deleteIspNotification(notificationId);
        showNotifications(); // Reload notifications
        loadNotificationCount(); // Update badge
    } catch (error) {
        alert('Error deleting notification: ' + error.message);
    }
}

// Close notifications modal
function closeNotifications() {
    document.getElementById('notifications-modal').style.display = 'none';
    loadNotificationCount(); // Refresh count
}

// Store loaded data for filtering
let allRequests = [];
let allCustomers = [];

// Load requests
async function loadRequests() {
    const loading = document.getElementById('loading-requests');
    const table = document.getElementById('requests-table');
    const tbody = document.getElementById('requests-tbody');
    const errorMsg = document.getElementById('error-message');
    
    try {
        loading.style.display = 'block';
        table.style.display = 'none';
        
        const requests = await api.getRequests({ status: 'PENDING' });
        allRequests = requests; // Store for filtering
        
        renderRequests(requests);
        
        loading.style.display = 'none';
        table.style.display = 'block';
    } catch (error) {
        loading.style.display = 'none';
        errorMsg.textContent = error.message || 'Failed to load requests';
        errorMsg.style.display = 'block';
    }
}

// Render requests
function renderRequests(requests) {
    const tbody = document.getElementById('requests-tbody');
    
    if (requests.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #64748b;">No pending requests</td></tr>';
    } else {
        tbody.innerHTML = requests.map(req => `
            <tr>
                <td>${req.id}</td>
                <td>${req.request_type}</td>
                <td>${req.target_first_name || ''} ${req.target_last_name || ''} (${req.target_user_id})</td>
                <td><span class="badge badge-warning">${req.status}</span></td>
                <td>${new Date(req.created_at).toLocaleDateString()}</td>
                <td class="actions">
                    <button class="btn btn-success btn-sm" onclick="acceptRequest(${req.id}, '${req.request_type}')">Accept</button>
                    <button class="btn btn-danger btn-sm" onclick="denyRequest(${req.id})">Deny</button>
                </td>
            </tr>
        `).join('');
    }
}

// Filter requests
function filterRequests() {
    const searchTerm = document.getElementById('search-requests').value.toLowerCase();
    const filterType = document.getElementById('filter-request-type').value;
    
    let filtered = allRequests;
    
    // Filter by type
    if (filterType) {
        filtered = filtered.filter(req => req.request_type === filterType);
    }
    
    // Filter by search term
    if (searchTerm) {
        filtered = filtered.filter(req => 
            req.id.toString().includes(searchTerm) ||
            req.request_type.toLowerCase().includes(searchTerm) ||
            (req.target_first_name && req.target_first_name.toLowerCase().includes(searchTerm)) ||
            (req.target_last_name && req.target_last_name.toLowerCase().includes(searchTerm)) ||
            req.target_user_id.toString().includes(searchTerm) ||
            (req.bundle_name && req.bundle_name.toLowerCase().includes(searchTerm))
        );
    }
    
    renderRequests(filtered);
}

// Load customers
async function loadCustomers() {
    const loading = document.getElementById('loading-customers');
    const table = document.getElementById('customers-table');
    const tbody = document.getElementById('customers-tbody');
    const errorMsg = document.getElementById('error-message');
    
    try {
        loading.style.display = 'block';
        table.style.display = 'none';
        
        const customers = await api.getCustomers();
        allCustomers = customers; // Store for filtering
        
        // Debug: log first customer to see what data we're getting
        if (customers.length > 0) {
            console.log('First customer data:', customers[0]);
            console.log('Payment status:', customers[0].payment_status);
            console.log('Latest invoice ID:', customers[0].latest_invoice_id);
        }
        
        renderCustomers(customers);
        
        loading.style.display = 'none';
        table.style.display = 'block';
    } catch (error) {
        loading.style.display = 'none';
        errorMsg.textContent = error.message || 'Failed to load customers';
        errorMsg.style.display = 'block';
    }
}

// Render customers
function renderCustomers(customers) {
    const tbody = document.getElementById('customers-tbody');
    
    if (customers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="12" style="text-align: center; color: #64748b;">No customers found</td></tr>';
    } else {
        tbody.innerHTML = customers.map(cust => {
            const isActive = cust.is_active === 1 || cust.subscription_status === 'ACTIVE';
            const statusBadge = isActive ? 
                '<span class="badge badge-success">Active</span>' : 
                '<span class="badge badge-danger">Inactive</span>';
            const bundleInfo = cust.bundle_name ? 
                `${cust.bundle_name} ($${parseFloat(cust.monthly_price || 0).toFixed(2)}/mo)` : 
                'No bundle';
            const renewalDate = cust.subscription_end_date ? 
                new Date(cust.subscription_end_date).toLocaleDateString() : 
                'N/A';
            const amountDue = parseFloat(cust.total_due || 0).toFixed(2);
            const bundleCost = parseFloat(cust.bundle_cost || 0).toFixed(2);
            const additionalCosts = parseFloat(cust.additional_costs || 0).toFixed(2);
            
            // Payment status buttons (clickable to toggle)
            let paymentButtons = '';
            const invoiceId = (cust.latest_invoice_id !== null && cust.latest_invoice_id !== undefined) ? cust.latest_invoice_id : null;
            
            if (cust.payment_status === 'PAID' && invoiceId) {
                paymentButtons = `<button class="btn btn-sm btn-success" onclick="updateInvoiceStatus(${invoiceId}, 'paid')" style="padding: 0.25rem 0.5rem; font-size: 0.875rem; cursor: pointer;">Paid</button>`;
            } else if (cust.payment_status === 'UNPAID' && invoiceId) {
                paymentButtons = `<button class="btn btn-sm btn-danger" onclick="updateInvoiceStatus(${invoiceId}, 'due')" style="padding: 0.25rem 0.5rem; font-size: 0.875rem; cursor: pointer;">Unpaid</button>`;
            } else {
                paymentButtons = '<span class="badge badge-secondary">No Invoice</span>';
            }
            
            return `
                <tr style="cursor: pointer;" onclick="viewCustomerDetail(${cust.id}, event)" onmouseover="this.style.backgroundColor='#f8fafc'" onmouseout="this.style.backgroundColor=''">
                    <td onclick="event.stopPropagation()"><input type="checkbox" class="customer-checkbox" value="${cust.id}" onchange="updateSelectAllState()"></td>
                    <td>${cust.id}</td>
                    <td>${cust.first_name} ${cust.last_name}</td>
                    <td>${cust.phone || 'N/A'}</td>
                    <td>${new Date(cust.created_at).toLocaleDateString()}</td>
                    <td>${bundleInfo}</td>
                    <td>${statusBadge}</td>
                    <td>${renewalDate}</td>
                    <td>$${amountDue}</td>
                    <td>$${bundleCost}</td>
                    <td>$${additionalCosts}</td>
                    <td onclick="event.stopPropagation()">${paymentButtons}</td>
                </tr>
            `;
        }).join('');
    }
}

// Toggle select all customers
function toggleSelectAll() {
    const selectAll = document.getElementById('select-all-customers');
    const checkboxes = document.querySelectorAll('.customer-checkbox');
    checkboxes.forEach(checkbox => {
        checkbox.checked = selectAll.checked;
    });
}

// Select all customers
function selectAllCustomers() {
    const selectAll = document.getElementById('select-all-customers');
    selectAll.checked = true;
    toggleSelectAll();
}

// Get selected customer IDs
function getSelectedCustomerIds() {
    const checkboxes = document.querySelectorAll('.customer-checkbox:checked');
    return Array.from(checkboxes).map(cb => parseInt(cb.value));
}

// Renew selected customers
async function renewSelectedCustomers() {
    const selectedIds = getSelectedCustomerIds();
    
    if (selectedIds.length === 0) {
        alert('Please select at least one customer to renew.');
        return;
    }
    
    if (!confirm(`Renew ${selectedIds.length} selected customer(s)?`)) {
        return;
    }
    
    try {
        const result = await api.bulkRenewCustomers(selectedIds);
        const successCount = result.results.filter(r => r.success).length;
        const failCount = result.results.filter(r => !r.success).length;
        
        if (failCount > 0) {
            const errors = result.results.filter(r => !r.success).map(r => `Customer ${r.customerId}: ${r.error}`).join('\n');
            alert(`Renewal completed.\n\nSuccess: ${successCount} customer(s)\nFailed: ${failCount} customer(s)\n\nErrors:\n${errors}`);
        } else {
            alert(`Successfully renewed ${successCount} customer(s).`);
        }
        
        loadCustomers();
        loadDashboardStats();
    } catch (error) {
        alert('Error renewing customers: ' + error.message);
    }
}

// Delete selected customers
async function deleteSelectedCustomers() {
    const selectedIds = getSelectedCustomerIds();
    
    if (selectedIds.length === 0) {
        alert('Please select at least one customer to delete.');
        return;
    }
    
    if (!confirm(`Delete ${selectedIds.length} selected customer(s)?\n\nNote: Invoices will be preserved.`)) {
        return;
    }
    
    if (!confirm('Are you sure? This action cannot be undone.')) {
        return;
    }
    
    try {
        const result = await api.bulkDeleteCustomers(selectedIds);
        const successCount = result.results.filter(r => r.success).length;
        const failCount = result.results.filter(r => !r.success).length;
        
        if (failCount > 0) {
            const errors = result.results.filter(r => !r.success).map(r => `Customer ${r.customerId}: ${r.error}`).join('\n');
            alert(`Deleted ${successCount} customer(s).\n\nFailed to delete ${failCount} customer(s):\n${errors}`);
        } else {
            alert(`Successfully deleted ${successCount} customer(s).`);
        }
        
        loadCustomers();
        loadDashboardStats();
    } catch (error) {
        alert('Error deleting customers: ' + error.message);
    }
}

// Update select all checkbox state
function updateSelectAllState() {
    const checkboxes = document.querySelectorAll('.customer-checkbox');
    const selectAll = document.getElementById('select-all-customers');
    const checkedCount = Array.from(checkboxes).filter(cb => cb.checked).length;
    selectAll.checked = checkedCount === checkboxes.length && checkboxes.length > 0;
    selectAll.indeterminate = checkedCount > 0 && checkedCount < checkboxes.length;
}

// Update invoice status
async function updateInvoiceStatus(invoiceId, currentStatus) {
    const newStatus = currentStatus === 'paid' ? 'due' : 'paid';
    const confirmMessage = `Mark invoice as ${newStatus}?`;
    
    if (!confirm(confirmMessage)) {
        return;
    }
    
    try {
        await api.updateInvoiceStatus(invoiceId, newStatus);
        alert(`Invoice status updated to ${newStatus}`);
        loadCustomers();
        loadDashboardStats();
    } catch (error) {
        alert('Error updating invoice status: ' + error.message);
    }
}

// Filter customers
function filterCustomers() {
    const searchTerm = document.getElementById('search-customers').value.toLowerCase();
    
    let filtered = allCustomers;
    
    if (searchTerm) {
        filtered = filtered.filter(cust => 
            cust.id.toString().includes(searchTerm) ||
            cust.first_name.toLowerCase().includes(searchTerm) ||
            cust.last_name.toLowerCase().includes(searchTerm) ||
            cust.email.toLowerCase().includes(searchTerm) ||
            (cust.phone && cust.phone.includes(searchTerm)) ||
            (cust.bundle_name && cust.bundle_name.toLowerCase().includes(searchTerm)) ||
            (cust.payment_status && cust.payment_status.toLowerCase().includes(searchTerm))
        );
    }
    
    renderCustomers(filtered);
}

async function acceptRequest(requestId, requestType) {
    if (!confirm('Accept this request?')) return;
    
    try {
        if (requestType === 'RENEWAL') {
            await api.acceptRenewal(requestId);
        } else if (requestType === 'ADD_DAYS') {
            await api.acceptAddDays(requestId);
        } else if (requestType === 'CHANGE_BUNDLE') {
            await api.acceptChangeBundle(requestId);
        }
        alert('Request accepted');
        loadRequests();
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

async function denyRequest(requestId) {
    if (!confirm('Deny this request?')) return;
    
    try {
        await api.denyRequest(requestId);
        alert('Request denied');
        loadRequests();
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

function viewCustomer(customerId) {
    window.location.href = `/isp-customer-detail.html?id=${customerId}`;
}

function viewCustomerDetail(customerId, event) {
    // Don't navigate if clicking on checkbox or button
    if (event && (event.target.type === 'checkbox' || event.target.tagName === 'BUTTON')) {
        return;
    }
    window.location.href = `/isp-customer-detail.html?id=${customerId}`;
}

// Edit customer
async function editCustomer(customerId) {
    try {
        const customer = await api.getCustomerDetail(customerId);
        
        // Populate form
        document.getElementById('edit-customer-id').value = customer.id;
        document.getElementById('edit-first-name').value = customer.first_name;
        document.getElementById('edit-last-name').value = customer.last_name;
        document.getElementById('edit-email').value = customer.email;
        document.getElementById('edit-phone').value = customer.phone || '';
        
        // Show modal
        document.getElementById('edit-customer-modal').style.display = 'block';
    } catch (error) {
        alert('Error loading customer: ' + error.message);
    }
}

// Close edit modal
function closeEditModal() {
    document.getElementById('edit-customer-modal').style.display = 'none';
    document.getElementById('edit-customer-form').reset();
}

// Handle edit form submission
document.getElementById('edit-customer-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const customerId = document.getElementById('edit-customer-id').value;
    const data = {
        firstName: document.getElementById('edit-first-name').value,
        lastName: document.getElementById('edit-last-name').value,
        email: document.getElementById('edit-email').value,
        phone: document.getElementById('edit-phone').value
    };
    
    try {
        await api.updateCustomer(customerId, data);
        alert('Customer updated successfully!');
        closeEditModal();
        loadCustomers(); // Reload customers list
    } catch (error) {
        alert('Error updating customer: ' + error.message);
    }
});

// Delete customer
async function deleteCustomer(customerId) {
    const customer = allCustomers.find(c => c.id == customerId);
    const customerName = customer ? `${customer.first_name} ${customer.last_name}` : 'this customer';
    
    if (!confirm(`Are you sure you want to delete ${customerName}? This action cannot be undone.`)) {
        return;
    }
    
    try {
        await api.deleteCustomer(customerId);
        alert('Customer deleted successfully!');
        loadCustomers(); // Reload customers list
    } catch (error) {
        alert('Error deleting customer: ' + error.message);
    }
}

// Load tickets
async function loadTickets() {
    const container = document.getElementById('tickets-container');
    
    try {
        const status = document.getElementById('filter-ticket-status')?.value || '';
        const priority = document.getElementById('filter-ticket-priority')?.value || '';
        
        const params = { limit: 100 };
        if (status) params.status = status;
        if (priority) params.priority = priority;
        
        const tickets = await api.getIspTickets(params);
        
        if (tickets.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: #64748b; padding: 20px;">No tickets found.</p>';
            return;
        }
        
        container.innerHTML = `
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Subject</th>
                            <th>Status</th>
                            <th>Priority</th>
                            <th>Created</th>
                            <th>Updated</th>
                            <th>Actions</th>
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
                                <tr>
                                    <td>${ticketId.substring(0, 8)}...</td>
                                    <td>${ticket.subject}</td>
                                    <td><span class="badge ${statusClass}">${ticket.status}</span></td>
                                    <td><span class="badge ${priorityClass}">${ticket.priority}</span></td>
                                    <td>${createdAt.toLocaleDateString()}</td>
                                    <td>${updatedAt.toLocaleDateString()}</td>
                                    <td>
                                        <button class="btn btn-sm btn-primary" onclick="viewTicket('${ticketId}')">View</button>
                                    </td>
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

// View ticket details
async function viewTicket(ticketId) {
    const modal = document.getElementById('ticket-detail-modal');
    const content = document.getElementById('ticket-detail-content');
    const subjectEl = document.getElementById('ticket-detail-subject');
    
    modal.style.display = 'block';
    content.innerHTML = '<div class="loading">Loading ticket...</div>';
    
    try {
        const ticket = await api.getIspTicket(ticketId);
        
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
                <div style="display: flex; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap;">
                    <div>
                        <strong>Status:</strong> 
                        <select id="ticket-status-select" onchange="updateTicketStatus('${ticketId}')" style="padding: 0.25rem 0.5rem; border: 1px solid #ddd; border-radius: 4px; margin-left: 0.5rem;">
                            <option value="OPEN" ${ticket.status === 'OPEN' ? 'selected' : ''}>OPEN</option>
                            <option value="IN_PROGRESS" ${ticket.status === 'IN_PROGRESS' ? 'selected' : ''}>IN_PROGRESS</option>
                            <option value="RESOLVED" ${ticket.status === 'RESOLVED' ? 'selected' : ''}>RESOLVED</option>
                            <option value="CLOSED" ${ticket.status === 'CLOSED' ? 'selected' : ''}>CLOSED</option>
                        </select>
                    </div>
                    <div>
                        <strong>Priority:</strong> 
                        <select id="ticket-priority-select" onchange="updateTicketPriority('${ticketId}')" style="padding: 0.25rem 0.5rem; border: 1px solid #ddd; border-radius: 4px; margin-left: 0.5rem;">
                            <option value="LOW" ${ticket.priority === 'LOW' ? 'selected' : ''}>LOW</option>
                            <option value="MEDIUM" ${ticket.priority === 'MEDIUM' ? 'selected' : ''}>MEDIUM</option>
                            <option value="HIGH" ${ticket.priority === 'HIGH' ? 'selected' : ''}>HIGH</option>
                            <option value="URGENT" ${ticket.priority === 'URGENT' ? 'selected' : ''}>URGENT</option>
                        </select>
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
                                            <strong>${msg.isCustomer ? 'Customer' : 'Support'}</strong>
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
            </div>
        `;
    } catch (error) {
        console.error('Error loading ticket:', error);
        content.innerHTML = `<p style="color: red; padding: 20px;">Error loading ticket: ${error.message}</p>`;
    }
}

// Update ticket status
async function updateTicketStatus(ticketId) {
    const status = document.getElementById('ticket-status-select').value;
    
    try {
        await api.updateTicketStatus(ticketId, status);
        // Reload ticket to show updated status
        await viewTicket(ticketId);
        loadTickets(); // Reload tickets list
    } catch (error) {
        alert('Error updating ticket status: ' + error.message);
    }
}

// Update ticket priority
async function updateTicketPriority(ticketId) {
    const priority = document.getElementById('ticket-priority-select').value;
    
    try {
        await api.updateTicketPriority(ticketId, priority);
        // Reload ticket to show updated priority
        await viewTicket(ticketId);
        loadTickets(); // Reload tickets list
    } catch (error) {
        alert('Error updating ticket priority: ' + error.message);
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
        await api.addIspTicketMessage(ticketId, messageText);
        document.getElementById('ticket-message-form').reset();
        // Reload ticket to show new message
        await viewTicket(ticketId);
        loadTickets(); // Reload tickets list
    } catch (error) {
        alert('Error sending message: ' + error.message);
    }
}

// Close modal
function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

// Load on page load
loadRequests();
loadCustomers();
loadDashboardStats();
loadNotificationCount();
loadTickets();

// Refresh notification count every 30 seconds
setInterval(loadNotificationCount, 30000);

// Add Customer Functions
async function openAddCustomerModal() {
    const modal = document.getElementById('add-customer-modal');
    modal.style.display = 'block';
    
    // Load bundles
    try {
        const bundles = await api.getIspBundles();
        const bundleSelect = document.getElementById('add-bundle-id');
        bundleSelect.innerHTML = '<option value="">Select a bundle...</option>';
        
        bundles.forEach(bundle => {
            const option = document.createElement('option');
            option.value = bundle.id;
            option.textContent = `${bundle.name} - $${parseFloat(bundle.monthly_price).toFixed(2)}/month`;
            bundleSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading bundles:', error);
        document.getElementById('add-bundle-id').innerHTML = '<option value="">Error loading bundles</option>';
    }
    
    // Set default dates
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    document.getElementById('add-start-date').value = todayStr;
    updateEndDate(); // Calculate end date from start date
    
    // Clear form
    document.getElementById('add-customer-form').reset();
    
    // Set default values again after reset
    document.getElementById('add-start-date').value = todayStr;
    updateEndDate();
    document.getElementById('add-country').value = 'US';
    document.getElementById('add-create-invoice').checked = true;
}

// Update end date automatically when start date changes
function updateEndDate() {
    const startDateInput = document.getElementById('add-start-date');
    const endDateInput = document.getElementById('add-end-date');
    
    if (startDateInput.value) {
        const startDate = new Date(startDateInput.value);
        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + 1); // Same day, next month
        
        endDateInput.value = endDate.toISOString().split('T')[0];
    }
}

function closeAddCustomerModal() {
    document.getElementById('add-customer-modal').style.display = 'none';
    document.getElementById('add-customer-form').reset();
}

async function createCustomer(event) {
    event.preventDefault();
    
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    
    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating...';
        
        // Collect form data
        const email = document.getElementById('add-email').value;
        const password = document.getElementById('add-password').value;
        const firstName = document.getElementById('add-first-name').value;
        const lastName = document.getElementById('add-last-name').value;
        const phone = document.getElementById('add-phone').value;
        const preferredLanguage = document.getElementById('add-preferred-language').value;
        const marketingConsent = document.getElementById('add-marketing-consent').checked ? 1 : 0;
        
        // Address data
        const streetAddress = document.getElementById('add-street-address').value;
        const city = document.getElementById('add-city').value;
        const postalCode = document.getElementById('add-postal-code').value;
        const state = document.getElementById('add-state').value;
        const country = document.getElementById('add-country').value;
        const addressType = document.getElementById('add-address-type').value;
        
        // Subscription data
        const bundleId = parseInt(document.getElementById('add-bundle-id').value);
        const startDate = document.getElementById('add-start-date').value;
        const endDate = document.getElementById('add-end-date').value;
        const createInvoice = document.getElementById('add-create-invoice').checked;
        
        // Validate dates
        if (new Date(endDate) <= new Date(startDate)) {
            alert('End date must be after start date');
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
            return;
        }
        
        // Build request payload
        const payload = {
            email,
            password,
            firstName,
            lastName,
            phone: phone || null,
            preferredLanguage,
            marketingConsent,
            address: (streetAddress || city || postalCode) ? {
                streetAddress,
                city,
                stateProvince: state,
                postalCode,
                country,
                addressType,
                isPrimary: true
            } : null,
            subscription: bundleId ? {
                bundleId,
                startDate,
                endDate,
                createInvoice
            } : null
        };
        
        const result = await api.createCustomer(payload);
        
        alert(`Customer created successfully! User ID: ${result.userId}${result.subscriptionId ? `, Subscription ID: ${result.subscriptionId}` : ''}`);
        
        // Close modal and reload customers
        closeAddCustomerModal();
        await loadCustomers();
    } catch (error) {
        console.error('Error creating customer:', error);
        alert(`Error creating customer: ${error.message}`);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}

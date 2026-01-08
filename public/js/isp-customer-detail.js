// Check auth on page load
const user = checkAuth();
if (user && user.role !== 'ISP_OWNER' && user.role !== 'ISP_STAFF') {
    window.location.href = '/';
}

// Display user info
if (user) {
    document.getElementById('user-info').textContent = `${user.firstName} ${user.lastName}`;
}

// Get customer ID from URL
const urlParams = new URLSearchParams(window.location.search);
const customerId = urlParams.get('id');

if (!customerId) {
    document.getElementById('error-message').textContent = 'No customer ID provided';
    document.getElementById('error-message').style.display = 'block';
    document.getElementById('loading').style.display = 'none';
} else {
    loadCustomerDetails();
}

let customerData = null;

// Load all customer details
async function loadCustomerDetails() {
    try {
        document.getElementById('loading').style.display = 'block';
        document.getElementById('customer-content').style.display = 'none';

        // Fetch customer data
        customerData = await api.getCustomerDetail(customerId);

        // Display customer info
        displayCustomerInfo(customerData);

        // Display current subscription
        displayCurrentSubscription(customerData.currentSubscription);

        // Display all subscriptions
        displayAllSubscriptions(customerData.subscriptionHistory);

        // Display invoices
        displayInvoices(customerData.invoices);

        // Display requests and reports
        displayRequestsAndReports(customerData.serviceRequests || []);

        // Display addresses
        displayAddresses(customerData.addresses);

        document.getElementById('loading').style.display = 'none';
        document.getElementById('customer-content').style.display = 'block';
    } catch (error) {
        console.error('Error loading customer details:', error);
        document.getElementById('error-message').textContent = 'Failed to load customer details: ' + error.message;
        document.getElementById('error-message').style.display = 'block';
        document.getElementById('loading').style.display = 'none';
    }
}

// Display customer info
function displayCustomerInfo(customer) {
    document.getElementById('view-name').textContent = `${customer.first_name} ${customer.last_name}`;
    document.getElementById('view-email').textContent = customer.email || 'N/A';
    document.getElementById('view-phone').textContent = customer.phone || 'N/A';
    document.getElementById('view-id').textContent = customer.id;
    document.getElementById('view-dob').textContent = customer.date_of_birth ? new Date(customer.date_of_birth).toLocaleDateString() : 'N/A';
    document.getElementById('view-created').textContent = new Date(customer.created_at).toLocaleDateString();
    document.getElementById('view-language').textContent = customer.preferred_language || 'en';
    document.getElementById('view-marketing').textContent = customer.marketing_consent ? 'Yes' : 'No';
}

// Display current subscription
function displayCurrentSubscription(subscription) {
    const container = document.getElementById('current-subscription-content');

    if (!subscription) {
        container.innerHTML = '<p style="color: #64748b;">No active subscription</p>';
        return;
    }

    const today = new Date();
    const startDate = new Date(subscription.start_date);
    const endDate = new Date(subscription.end_date);
    const isCurrent = today >= startDate && today <= endDate;

    container.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem;">
            <div>
                <strong>Bundle:</strong> ${subscription.bundle_name}
            </div>
            <div>
                <strong>Status:</strong> <span class="badge badge-${subscription.status === 'ACTIVE' ? 'success' : 'danger'}">${subscription.status}</span>
            </div>
            <div>
                <strong>Start Date:</strong> ${startDate.toLocaleDateString()}
            </div>
            <div>
                <strong>End Date:</strong> ${endDate.toLocaleDateString()}
            </div>
            <div>
                <strong>Monthly Price:</strong> $${parseFloat(subscription.monthly_price || 0).toFixed(2)}
            </div>
            <div>
                <strong>Period:</strong> ${isCurrent ? 'Current' : startDate > today ? 'Future' : 'Past'}
            </div>
        </div>
    `;
}

// Display all subscriptions
function displayAllSubscriptions(subscriptions) {
    const tbody = document.getElementById('subscriptions-tbody');

    if (!subscriptions || subscriptions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: #64748b;">No subscriptions found</td></tr>';
        return;
    }

    const today = new Date();

    tbody.innerHTML = subscriptions.map(sub => {
        const startDate = new Date(sub.start_date);
        const endDate = new Date(sub.end_date);
        const isCurrent = today >= startDate && today <= endDate;
        const isFuture = startDate > today;
        const period = isCurrent ? 'Current' : isFuture ? 'Future' : 'Past';
        const periodClass = isCurrent ? 'success' : isFuture ? 'info' : 'secondary';

        return `
            <tr>
                <td>${sub.id}</td>
                <td>${sub.bundle_name}</td>
                <td><span class="badge badge-${sub.status === 'ACTIVE' ? 'success' : 'danger'}">${sub.status}</span></td>
                <td>${startDate.toLocaleDateString()}</td>
                <td>${endDate.toLocaleDateString()}</td>
                <td><span class="badge badge-${periodClass}">${period}</span></td>
                <td>$${parseFloat(sub.monthly_price || 0).toFixed(2)}</td>
                <td>
                    ${isFuture ? `
                        <button class="btn btn-danger btn-sm" onclick="endSubscription(${sub.id})" title="End Subscription">Stop/End</button>
                    ` : ''}
                    ${isCurrent || isFuture ? `
                        <button class="btn btn-warning btn-sm" onclick="openAddDaysModal(${sub.id})" title="Add Days">Add Days</button>
                    ` : ''}
                    ${period === 'Past' || isCurrent ? `
                        <button class="btn btn-primary btn-sm" onclick="renewSubscription(${sub.id})" title="Renew Subscription">Renew</button>
                    ` : ''}
                </td>
            </tr>
        `;
    }).join('');
}

// Display invoices
function displayInvoices(invoices) {
    const tbody = document.getElementById('invoices-tbody');

    if (!invoices || invoices.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: #64748b;">No invoices found</td></tr>';
        return;
    }

    tbody.innerHTML = invoices.map(inv => {
        const issueDate = new Date(inv.issue_date);
        const dueDate = new Date(inv.due_date);
        const paidDate = inv.paid_date ? new Date(inv.paid_date) : null;
        const statusBadge = inv.status === 'paid' ? 
            '<span class="badge badge-success">Paid</span>' : 
            '<span class="badge badge-warning">Due</span>';
        
        const actionButton = inv.status === 'due' ?
            `<button class="btn btn-sm btn-success" onclick="updateInvoiceStatus(${inv.id}, 'paid')">Mark as Paid</button>` :
            `<button class="btn btn-sm btn-warning" onclick="updateInvoiceStatus(${inv.id}, 'due')">Mark as Due</button>`;

        return `
            <tr>
                <td>${inv.invoice_number}</td>
                <td>${inv.subscription_id}</td>
                <td>${inv.reason_for_invoice}</td>
                <td>$${parseFloat(inv.amount_due || 0).toFixed(2)}</td>
                <td>${issueDate.toLocaleDateString()}</td>
                <td>${dueDate.toLocaleDateString()}</td>
                <td>${paidDate ? paidDate.toLocaleDateString() : 'N/A'}</td>
                <td>${statusBadge}</td>
                <td>${actionButton}</td>
            </tr>
        `;
    }).join('');
}

// Update invoice status
async function updateInvoiceStatus(invoiceId, newStatus) {
    const confirmMessage = `Mark invoice as ${newStatus}?`;
    
    if (!confirm(confirmMessage)) {
        return;
    }
    
    try {
        await api.updateInvoiceStatus(invoiceId, newStatus);
        alert(`Invoice status updated to ${newStatus}`);
        loadCustomerDetails(); // Reload to show updated status
    } catch (error) {
        alert('Error updating invoice status: ' + error.message);
    }
}

// Display requests and reports
function displayRequestsAndReports(serviceRequests) {
    // Separate requests and reports
    const requests = serviceRequests.filter(sr => sr.request_type !== 'report');
    const reports = serviceRequests.filter(sr => sr.request_type === 'report');

    // Display requests
    const requestsTbody = document.getElementById('requests-tbody');
    if (!requests || requests.length === 0) {
        requestsTbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #64748b;">No service requests found</td></tr>';
    } else {
        requestsTbody.innerHTML = requests.map(req => {
            const createdDate = new Date(req.created_at);
            const updatedDate = new Date(req.updated_at);
            const statusClass = req.status === 'PENDING' ? 'warning' : req.status === 'ACCEPTED' ? 'success' : 'danger';
            
            return `
                <tr>
                    <td>${req.id}</td>
                    <td>${req.request_type || 'N/A'}</td>
                    <td><span class="badge badge-${statusClass}">${req.status}</span></td>
                    <td>${req.bundle_name || 'N/A'}</td>
                    <td>${createdDate.toLocaleDateString()} ${createdDate.toLocaleTimeString()}</td>
                    <td>${updatedDate.toLocaleDateString()} ${updatedDate.toLocaleTimeString()}</td>
                    <td>
                        ${req.status === 'PENDING' ? `
                            <button class="btn btn-primary btn-sm" onclick="acceptRequest(${req.id}, '${req.request_type}')">Accept</button>
                            <button class="btn btn-secondary btn-sm" onclick="denyRequestById(${req.id})">Deny</button>
                        ` : '-'}
                    </td>
                </tr>
            `;
        }).join('');
    }

    // Display reports
    const reportsTbody = document.getElementById('reports-tbody');
    if (!reports || reports.length === 0) {
        reportsTbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #64748b;">No reports found</td></tr>';
    } else {
        reportsTbody.innerHTML = reports.map(rep => {
            const createdDate = new Date(rep.created_at);
            const updatedDate = new Date(rep.updated_at);
            const statusClass = rep.status === 'PENDING' ? 'warning' : rep.status === 'RESOLVED' ? 'success' : 'danger';
            
            return `
                <tr>
                    <td>${rep.id}</td>
                    <td>${rep.category || 'N/A'}</td>
                    <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${rep.message || ''}">${rep.message || 'N/A'}</td>
                    <td><span class="badge badge-${statusClass}">${rep.status}</span></td>
                    <td>${createdDate.toLocaleDateString()} ${createdDate.toLocaleTimeString()}</td>
                    <td>${updatedDate.toLocaleDateString()} ${updatedDate.toLocaleTimeString()}</td>
                </tr>
            `;
        }).join('');
    }
}

// Accept request
async function acceptRequest(requestId, requestType) {
    if (!confirm(`Accept this ${requestType} request?`)) {
        return;
    }
    
    try {
        let result;
        if (requestType === 'renewal') {
            result = await api.acceptRenewal(requestId);
        } else if (requestType === 'add_days') {
            result = await api.acceptAddDays(requestId);
        } else if (requestType === 'change_bundle') {
            result = await api.acceptChangeBundle(requestId);
        } else {
            alert('Unknown request type');
            return;
        }
        
        alert('Request accepted successfully!');
        loadCustomerDetails(); // Reload to show updated status
    } catch (error) {
        alert('Error accepting request: ' + error.message);
    }
}

// Deny request
async function denyRequestById(requestId) {
    const reason = prompt('Enter reason for denial (optional):');
    if (reason === null) return; // User cancelled
    
    try {
        await api.denyRequest(requestId, { reason: reason || null });
        alert('Request denied successfully!');
        loadCustomerDetails(); // Reload to show updated status
    } catch (error) {
        alert('Error denying request: ' + error.message);
    }
}

// Display addresses
function displayAddresses(addresses) {
    const container = document.getElementById('addresses-content');

    if (!addresses || addresses.length === 0) {
        container.innerHTML = '<p style="color: #64748b;">No addresses on file</p>';
        return;
    }

    container.innerHTML = addresses.map(addr => `
        <div style="padding: 1rem; background: #f8fafc; border-radius: 4px; margin-bottom: 0.5rem;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <strong>${addr.address_type || 'Address'}${addr.is_primary ? ' (Primary)' : ''}</strong>
                    <div style="margin-top: 0.5rem; color: #64748b;">
                        ${addr.street_address}<br>
                        ${addr.city}, ${addr.state_province || ''} ${addr.postal_code}<br>
                        ${addr.country}
                    </div>
                </div>
            </div>
        </div>
    `).join('');
}

// Toggle edit mode
function toggleEditMode() {
    document.getElementById('customer-info-view').style.display = 'none';
    document.getElementById('customer-info-edit').style.display = 'block';

    // Populate edit form
    document.getElementById('edit-first-name').value = customerData.first_name;
    document.getElementById('edit-last-name').value = customerData.last_name;
    document.getElementById('edit-email').value = customerData.email;
    document.getElementById('edit-phone').value = customerData.phone || '';
    document.getElementById('edit-dob').value = customerData.date_of_birth ? customerData.date_of_birth.split('T')[0] : '';
    document.getElementById('edit-language').value = customerData.preferred_language || 'en';
}

// Cancel edit
function cancelEdit() {
    document.getElementById('customer-info-view').style.display = 'block';
    document.getElementById('customer-info-edit').style.display = 'none';
}

// Handle edit form submission
document.getElementById('edit-customer-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = {
        firstName: document.getElementById('edit-first-name').value,
        lastName: document.getElementById('edit-last-name').value,
        email: document.getElementById('edit-email').value,
        phone: document.getElementById('edit-phone').value,
        dateOfBirth: document.getElementById('edit-dob').value || null,
        preferredLanguage: document.getElementById('edit-language').value
    };

    try {
        await api.updateCustomer(customerId, data);
        alert('Customer updated successfully!');
        cancelEdit();
        loadCustomerDetails(); // Reload to show updated data
    } catch (error) {
        alert('Error updating customer: ' + error.message);
    }
});

// Go back to dashboard
function goBack() {
    window.location.href = '/isp.html';
}

// Subscription Management Functions

let currentSubscriptionIdForAction = null;

// Add Subscription Modal
async function openAddSubscriptionModal() {
    const modal = document.getElementById('add-subscription-modal');
    const bundleSelect = document.getElementById('add-subscription-bundle');
    
    try {
        bundleSelect.innerHTML = '<option value="">Loading bundles...</option>';
        const bundles = await api.getIspBundles();
        
        bundleSelect.innerHTML = '<option value="">Select a bundle</option>';
        bundles.forEach(bundle => {
            const option = document.createElement('option');
            option.value = bundle.id;
            option.textContent = `${bundle.name} - $${parseFloat(bundle.monthly_price || 0).toFixed(2)}/month`;
            bundleSelect.appendChild(option);
        });
        
        // Set default dates
        const today = new Date();
        const nextMonth = new Date(today);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        // Same day next month
        nextMonth.setDate(today.getDate());
        
        document.getElementById('add-subscription-start-date').value = today.toISOString().split('T')[0];
        document.getElementById('add-subscription-end-date').value = nextMonth.toISOString().split('T')[0];
        
        // Auto-update end date when start date changes
        document.getElementById('add-subscription-start-date').addEventListener('change', function() {
            const startDate = new Date(this.value);
            if (startDate) {
                const endDate = new Date(startDate);
                endDate.setMonth(endDate.getMonth() + 1);
                endDate.setDate(startDate.getDate()); // Same day next month
                document.getElementById('add-subscription-end-date').value = endDate.toISOString().split('T')[0];
            }
        });
        
        modal.style.display = 'block';
    } catch (error) {
        alert('Error loading bundles: ' + error.message);
    }
}

function closeAddSubscriptionModal() {
    document.getElementById('add-subscription-modal').style.display = 'none';
    document.getElementById('add-subscription-form').reset();
}

async function createSubscription(event) {
    event.preventDefault();
    
    const bundleId = document.getElementById('add-subscription-bundle').value;
    const startDate = document.getElementById('add-subscription-start-date').value;
    const endDate = document.getElementById('add-subscription-end-date').value;
    
    if (!bundleId || !startDate || !endDate) {
        alert('Please fill in all required fields');
        return;
    }
    
    if (new Date(endDate) <= new Date(startDate)) {
        alert('End date must be after start date');
        return;
    }
    
    try {
        await api.createSubscription(customerId, {
            bundleId: parseInt(bundleId),
            startDate,
            endDate
        });
        
        alert('Subscription created successfully!');
        closeAddSubscriptionModal();
        loadCustomerDetails();
    } catch (error) {
        alert('Error creating subscription: ' + error.message);
    }
}

// End Subscription
async function endSubscription(subscriptionId) {
    if (!confirm('Are you sure you want to end this subscription? This will set the end date to the start date.')) {
        return;
    }
    
    try {
        await api.endSubscription(subscriptionId);
        alert('Subscription ended successfully!');
        loadCustomerDetails();
    } catch (error) {
        alert('Error ending subscription: ' + error.message);
    }
}

// Add Days Modal
function openAddDaysModal(subscriptionId) {
    currentSubscriptionIdForAction = subscriptionId;
    document.getElementById('add-days-modal').style.display = 'block';
    document.getElementById('add-days-count').value = '';
}

function closeAddDaysModal() {
    document.getElementById('add-days-modal').style.display = 'none';
    document.getElementById('add-days-form').reset();
    currentSubscriptionIdForAction = null;
}

async function addDaysToSubscription(event) {
    event.preventDefault();
    
    if (!currentSubscriptionIdForAction) {
        alert('No subscription selected');
        return;
    }
    
    const days = parseInt(document.getElementById('add-days-count').value);
    
    if (!days || days < 1) {
        alert('Please enter a valid number of days (at least 1)');
        return;
    }
    
    try {
        await api.addDaysToSubscription(currentSubscriptionIdForAction, days);
        alert('Days added successfully!');
        closeAddDaysModal();
        loadCustomerDetails();
    } catch (error) {
        alert('Error adding days: ' + error.message);
    }
}

// Renew Subscription (works like bulk renew - no modal needed)
async function renewSubscription(subscriptionId) {
    if (!confirm('Renew this subscription? A new subscription will be created starting the day after the current active subscription ends.')) {
        return;
    }
    
    try {
        await api.renewSubscription(subscriptionId);
        alert('Subscription renewed successfully!');
        loadCustomerDetails();
    } catch (error) {
        alert('Error renewing subscription: ' + error.message);
    }
}

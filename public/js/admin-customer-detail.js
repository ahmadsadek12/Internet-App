// Check auth on page load
const user = checkAuth();
if (user && user.role !== 'ADMIN') {
    window.location.href = '/';
}

// Display user info
if (user) {
    document.getElementById('user-info').textContent = `${user.firstName} ${user.lastName}`;
}

// Get customer ID and ISP ID from URL
function getCustomerId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('customerId');
}

function getISPId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('ispId');
}

function goBack() {
    const ispId = getISPId();
    if (ispId) {
        window.location.href = `/admin-detail.html?id=${ispId}`;
    } else {
        window.location.href = '/admin.html';
    }
}

// Load customer details
async function loadCustomerDetails() {
    const customerId = getCustomerId();
    const ispId = getISPId();
    const loading = document.getElementById('loading');
    const details = document.getElementById('customer-details');
    const errorMsg = document.getElementById('error-message');
    
    if (!customerId || !ispId) {
        errorMsg.textContent = 'Customer ID or ISP ID not provided';
        errorMsg.style.display = 'block';
        loading.style.display = 'none';
        return;
    }
    
    try {
        loading.style.display = 'block';
        details.style.display = 'none';
        errorMsg.style.display = 'none';
        
        // Get full customer details from admin endpoint
        const customer = await api.getAdminCustomerDetail(ispId, customerId);
        
        // Update page title
        document.getElementById('customer-name').textContent = `Customer: ${customer.first_name} ${customer.last_name}`;
        
        // Customer info
        document.getElementById('customer-info').innerHTML = `
            <p><strong>ID:</strong> ${customer.id}</p>
            <p><strong>Name:</strong> ${customer.first_name} ${customer.last_name}</p>
            <p><strong>Email:</strong> ${customer.email}</p>
            <p><strong>Phone:</strong> ${customer.phone || 'N/A'}</p>
            <p><strong>Created:</strong> ${new Date(customer.created_at).toLocaleDateString()}</p>
            ${customer.date_of_birth ? `<p><strong>Date of Birth:</strong> ${new Date(customer.date_of_birth).toLocaleDateString()}</p>` : ''}
            <p><strong>Language:</strong> ${customer.preferred_language || 'en'}</p>
            ${customer.addresses && customer.addresses.length > 0 ? `
                <p><strong>Addresses:</strong></p>
                <ul>
                    ${customer.addresses.map(addr => `
                        <li>${addr.street}, ${addr.city}, ${addr.state} ${addr.postal_code} ${addr.is_primary ? '(Primary)' : ''}</li>
                    `).join('')}
                </ul>
            ` : ''}
        `;
        
        // Load subscription, invoices, and requests
        loadSubscription(customer);
        loadInvoices(customer);
        loadRequests(customer);
        
        loading.style.display = 'none';
        details.style.display = 'block';
    } catch (error) {
        loading.style.display = 'none';
        errorMsg.textContent = error.message || 'Failed to load customer details';
        errorMsg.style.display = 'block';
        console.error('Error loading customer details:', error);
    }
}

// Load subscription
function loadSubscription(customer) {
    const info = document.getElementById('subscription-info');
    
    if (customer.currentSubscription) {
        const sub = customer.currentSubscription;
        info.innerHTML = `
            <p><strong>Bundle:</strong> ${sub.bundle_name}</p>
            <p><strong>Status:</strong> ${sub.status}</p>
            <p><strong>Start Date:</strong> ${new Date(sub.start_date).toLocaleDateString()}</p>
            <p><strong>End Date:</strong> ${new Date(sub.end_date).toLocaleDateString()}</p>
            <p><strong>Monthly Price:</strong> $${parseFloat(sub.monthly_price || 0).toFixed(2)}</p>
            <p><strong>ISP:</strong> ${sub.isp_name}</p>
        `;
    } else {
        info.innerHTML = '<p>No active subscription</p>';
    }
    
    if (customer.subscriptionHistory && customer.subscriptionHistory.length > 0) {
        info.innerHTML += `
            <h4>Subscription History</h4>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Bundle</th>
                            <th>Status</th>
                            <th>Start Date</th>
                            <th>End Date</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${customer.subscriptionHistory.map(s => `
                            <tr>
                                <td>${s.bundle_name}</td>
                                <td>${s.status}</td>
                                <td>${new Date(s.start_date).toLocaleDateString()}</td>
                                <td>${new Date(s.end_date).toLocaleDateString()}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }
}

// Load invoices
function loadInvoices(customer) {
    const loading = document.getElementById('loading-invoices');
    const table = document.getElementById('invoices-table');
    const tbody = document.getElementById('invoices-tbody');
    
    loading.style.display = 'block';
    table.style.display = 'none';
    
    if (customer.invoices && customer.invoices.length > 0) {
        tbody.innerHTML = customer.invoices.map(inv => `
            <tr>
                <td>${inv.id}</td>
                <td>$${parseFloat(inv.amount_due || 0).toFixed(2)}</td>
                <td><span class="badge badge-${inv.status === 'PAID' ? 'success' : inv.status === 'OVERDUE' ? 'danger' : 'warning'}">${inv.status}</span></td>
                <td>${new Date(inv.issue_date).toLocaleDateString()}</td>
                <td>${inv.due_date ? new Date(inv.due_date).toLocaleDateString() : 'N/A'}</td>
            </tr>
        `).join('');
    } else {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #64748b;">No invoices found</td></tr>';
    }
    
    loading.style.display = 'none';
    table.style.display = 'block';
}

// Load requests
function loadRequests(customer) {
    const loading = document.getElementById('loading-requests');
    const table = document.getElementById('requests-table');
    const tbody = document.getElementById('requests-tbody');
    
    loading.style.display = 'block';
    table.style.display = 'none';
    
    if (customer.serviceRequests && customer.serviceRequests.length > 0) {
        tbody.innerHTML = customer.serviceRequests.map(req => `
            <tr>
                <td>${req.id}</td>
                <td>${req.request_type}</td>
                <td><span class="badge badge-${req.status === 'ACCEPTED' ? 'success' : req.status === 'DENIED' ? 'danger' : 'warning'}">${req.status}</span></td>
                <td>${new Date(req.created_at).toLocaleDateString()}</td>
                <td>${req.quote_amount ? `$${parseFloat(req.quote_amount).toFixed(2)}` : 'N/A'}</td>
            </tr>
        `).join('');
    } else {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #64748b;">No requests found</td></tr>';
    }
    
    loading.style.display = 'none';
    table.style.display = 'block';
}

// Load on page load
loadCustomerDetails();


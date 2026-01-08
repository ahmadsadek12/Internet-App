// Check auth on page load
const user = checkAuth();
if (user && user.role !== 'ADMIN') {
    window.location.href = '/';
}

// Display user info
if (user) {
    document.getElementById('user-info').textContent = `${user.firstName} ${user.lastName}`;
}

// Get ISP ID from URL
function getISPId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('id');
}

// Load ISP details
async function loadISPDetails() {
    const ispId = getISPId();
    const loading = document.getElementById('loading');
    const details = document.getElementById('isp-details');
    const errorMsg = document.getElementById('error-message');
    
    if (!ispId) {
        errorMsg.textContent = 'ISP ID not provided';
        errorMsg.style.display = 'block';
        loading.style.display = 'none';
        return;
    }
    
    try {
        loading.style.display = 'block';
        details.style.display = 'none';
        errorMsg.style.display = 'none';
        
        const isp = await api.getISPDetail(ispId);
        
        // Update page title
        document.getElementById('isp-name').textContent = `ISP Details: ${isp.name}`;
        
        // Update stats
        document.getElementById('customers-count').textContent = isp.customers_count || 0;
        document.getElementById('bundles-count').textContent = isp.bundles_count || 0;
        document.getElementById('subscriptions-count').textContent = isp.active_subscriptions_count || 0;
        
        // Billing info
        if (isp.billing) {
            document.getElementById('billing-info').innerHTML = `
                <p><strong>Total Due:</strong> $${parseFloat(isp.billing.total_due || 0).toFixed(2)}</p>
                <p><strong>Total Overdue:</strong> $${parseFloat(isp.billing.total_overdue || 0).toFixed(2)}</p>
                <p><strong>Total Paid:</strong> $${parseFloat(isp.billing.total_paid || 0).toFixed(2)}</p>
            `;
        } else {
            document.getElementById('billing-info').innerHTML = '<p>No billing data available</p>';
        }
        
        // Requests info
        if (isp.requests) {
            document.getElementById('requests-info').innerHTML = `
                <p><strong>Total Requests:</strong> ${isp.requests.total || 0}</p>
                <p><strong>Pending:</strong> ${isp.requests.pending || 0}</p>
                <p><strong>Accepted:</strong> ${isp.requests.accepted || 0}</p>
                <p><strong>Denied:</strong> ${isp.requests.denied || 0}</p>
            `;
        } else {
            document.getElementById('requests-info').innerHTML = '<p>No requests data available</p>';
        }
        
        // ISP info
        document.getElementById('isp-info').innerHTML = `
            <p><strong>Name:</strong> ${isp.name}</p>
            <p><strong>Registration Number:</strong> ${isp.registration_number || 'N/A'}</p>
            <p><strong>Contact Email:</strong> ${isp.contact_email || 'N/A'}</p>
            <p><strong>Contact Phone:</strong> ${isp.contact_phone || 'N/A'}</p>
            <p><strong>Address:</strong> ${isp.address || 'N/A'}</p>
            <p><strong>Status:</strong> <span class="badge badge-${isp.is_active ? 'success' : 'danger'}">${isp.is_active ? 'Active' : 'Inactive'}</span></p>
            ${isp.owner_email ? `<p><strong>Owner:</strong> ${isp.owner_first_name} ${isp.owner_last_name} (${isp.owner_email})</p>` : ''}
        `;
        
        loading.style.display = 'none';
        details.style.display = 'block';
    } catch (error) {
        loading.style.display = 'none';
        errorMsg.textContent = error.message || 'Failed to load ISP details';
        errorMsg.style.display = 'block';
        console.error('Error loading ISP details:', error);
    }
}

// Load customers for this ISP
async function loadCustomers() {
    const ispId = getISPId();
    const loading = document.getElementById('loading-customers');
    const table = document.getElementById('customers-table');
    const tbody = document.getElementById('customers-tbody');
    const errorMsg = document.getElementById('error-message');
    
    if (!ispId) {
        return;
    }
    
    try {
        loading.style.display = 'block';
        table.style.display = 'none';
        
        const customers = await api.getISPCustomers(ispId);
        
        if (customers.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #64748b;">No customers found</td></tr>';
        } else {
            tbody.innerHTML = customers.map(cust => `
                <tr>
                    <td>${cust.id}</td>
                    <td>${cust.first_name} ${cust.last_name}</td>
                    <td>${cust.email}</td>
                    <td>${cust.phone || 'N/A'}</td>
                    <td>${new Date(cust.created_at).toLocaleDateString()}</td>
                    <td>
                        <button class="btn btn-primary btn-sm" onclick="viewCustomer(${cust.id})">View</button>
                    </td>
                </tr>
            `).join('');
        }
        
        loading.style.display = 'none';
        table.style.display = 'block';
    } catch (error) {
        loading.style.display = 'none';
        errorMsg.textContent = error.message || 'Failed to load customers';
        errorMsg.style.display = 'block';
        console.error('Error loading customers:', error);
    }
}

function viewCustomer(customerId) {
    window.location.href = `/admin-customer-detail.html?customerId=${customerId}&ispId=${getISPId()}`;
}

// Load on page load
loadISPDetails();
loadCustomers();


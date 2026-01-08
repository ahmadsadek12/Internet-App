// Check auth on page load
const user = checkAuth();
if (user && user.role !== 'ADMIN') {
    window.location.href = '/';
}

// Display user info
if (user) {
    document.getElementById('user-info').textContent = `${user.firstName} ${user.lastName}`;
}

// Load ISPs
async function loadISPs() {
    const loading = document.getElementById('loading');
    const table = document.getElementById('isps-table');
    const tbody = document.getElementById('isps-tbody');
    const errorMsg = document.getElementById('error-message');
    
    try {
        loading.style.display = 'block';
        table.style.display = 'none';
        errorMsg.style.display = 'none';
        
        const isps = await api.getISPs();
        
        // Update stats
        const totalCustomers = isps.reduce((sum, isp) => sum + (isp.customers_count || 0), 0);
        const totalSubscriptions = isps.reduce((sum, isp) => sum + (isp.active_subscriptions_count || 0), 0);
        
        document.getElementById('total-isps').textContent = isps.length;
        document.getElementById('total-customers').textContent = totalCustomers;
        document.getElementById('total-subscriptions').textContent = totalSubscriptions;
        
        // Render table
        if (isps.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #64748b;">No ISPs found</td></tr>';
        } else {
            tbody.innerHTML = isps.map(isp => `
                <tr>
                    <td>${isp.id}</td>
                    <td>${isp.name}</td>
                    <td>${isp.customers_count || 0}</td>
                    <td>${isp.bundles_count || 0}</td>
                    <td>${isp.active_subscriptions_count || 0}</td>
                    <td>$${(isp.current_month_invoice_total || 0).toFixed(2)}</td>
                    <td>
                        <button class="btn btn-primary btn-sm" onclick="viewISP(${isp.id})">View</button>
                    </td>
                </tr>
            `).join('');
        }
        
        loading.style.display = 'none';
        table.style.display = 'block';
    } catch (error) {
        loading.style.display = 'none';
        errorMsg.textContent = error.message || 'Failed to load ISPs';
        errorMsg.style.display = 'block';
        console.error('Error loading ISPs:', error);
    }
}

function viewISP(ispId) {
    window.location.href = `/admin-detail.html?id=${ispId}`;
}

// Load on page load
loadISPs();


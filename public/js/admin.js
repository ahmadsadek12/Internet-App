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

// Add ISP Functions
function openAddIspModal() {
    const modal = document.getElementById('add-isp-modal');
    modal.style.display = 'block';
    
    // Clear form
    document.getElementById('add-isp-form').reset();
    
    // Set defaults
    document.getElementById('add-isp-active').checked = true;
}

function closeAddIspModal() {
    document.getElementById('add-isp-modal').style.display = 'none';
    document.getElementById('add-isp-form').reset();
}

async function createIsp(event) {
    event.preventDefault();
    
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;
    
    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating...';
        
        // Collect form data
        const ispData = {
            name: document.getElementById('add-isp-name').value,
            registrationNumber: document.getElementById('add-isp-registration-number').value || null,
            contactEmail: document.getElementById('add-isp-contact-email').value,
            contactPhone: document.getElementById('add-isp-contact-phone').value || null,
            address: document.getElementById('add-isp-address').value || null,
            isActive: document.getElementById('add-isp-active').checked,
            ownerEmail: document.getElementById('add-owner-email').value,
            ownerPassword: document.getElementById('add-owner-password').value,
            ownerFirstName: document.getElementById('add-owner-first-name').value,
            ownerLastName: document.getElementById('add-owner-last-name').value,
            ownerPhone: document.getElementById('add-owner-phone').value || null
        };
        
        const result = await api.createIsp(ispData);
        
        alert(`ISP created successfully! ISP ID: ${result.ispId}, Owner ID: ${result.ownerId}`);
        
        // Close modal and reload ISPs
        closeAddIspModal();
        await loadISPs();
    } catch (error) {
        console.error('Error creating ISP:', error);
        alert(`Error creating ISP: ${error.message}`);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}

// Load on page load
loadISPs();


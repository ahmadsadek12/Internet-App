// API Base URL (same server)
const API_BASE = '/api';

// Get stored token
function getToken() {
    return localStorage.getItem('token');
}

// Get stored user
function getUser() {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
}

// Save token and user
function saveAuth(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
}

// Clear auth
function clearAuth() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
}

// API request helper
async function apiRequest(endpoint, options = {}) {
    const token = getToken();
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };
    
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            if (response.status === 401) {
                clearAuth();
                window.location.href = '/';
                return;
            }
            throw new Error(data.error || 'Request failed');
        }
        
        return data;
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

// API methods
const api = {
    // Auth
    login: (email, password) => apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
    }),
    
    logout: () => apiRequest('/auth/logout', { method: 'POST' }),
    
    // Admin
    getISPs: () => apiRequest('/admin/isps'),
    createIsp: (data) => apiRequest('/admin/isps', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    getISPDetail: (ispId) => apiRequest(`/admin/isps/${ispId}`),
    getISPCustomers: (ispId) => apiRequest(`/admin/isps/${ispId}/customers`),
    getAdminCustomerDetail: (ispId, customerId) => apiRequest(`/admin/isps/${ispId}/customers/${customerId}`),
    sendNotification: (data) => apiRequest('/admin/notifications/send', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    
    // Customer
    getMe: () => apiRequest('/customer/me'),
    getCurrentSubscription: () => apiRequest('/customer/subscription/current'),
    getSubscriptions: () => apiRequest('/customer/subscriptions'),
    getInvoices: () => apiRequest('/customer/invoices'),
    getAvailableBundles: () => apiRequest('/customer/bundles'),
    getCustomerNotifications: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/customer/notifications?${query}`);
    },
    markCustomerNotificationAsRead: (notificationId) => apiRequest(`/customer/notifications/${notificationId}/read`, {
        method: 'PATCH'
    }),
    deleteCustomerNotification: (notificationId) => apiRequest(`/customer/notifications/${notificationId}`, {
        method: 'DELETE'
    }),
    // Tickets
    createTicket: (data) => apiRequest('/customer/tickets', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    getTickets: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/customer/tickets?${query}`);
    },
    getTicket: (ticketId) => apiRequest(`/customer/tickets/${ticketId}`),
    addTicketMessage: (ticketId, message) => apiRequest(`/customer/tickets/${ticketId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message })
    }),
    submitRenewalRequest: (data) => apiRequest('/customer/requests/renewal', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    submitAddDaysRequest: (data) => apiRequest('/customer/requests/add-days', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    submitStopRequest: (data) => apiRequest('/customer/requests/stop', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    submitBundleChangeRequest: (data) => apiRequest('/customer/requests/change-bundle', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    submitMessage: (data) => apiRequest('/customer/messages', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    
    // ISP
    getRequests: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/isp/requests?${query}`);
    },
    getCustomers: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/isp/customers?${query}`);
    },
    getIspBundles: () => apiRequest('/isp/bundles'),
    createCustomer: (data) => apiRequest('/isp/customers', {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    getCustomerDetail: (customerId) => apiRequest(`/isp/customers/${customerId}`),
    updateCustomer: (customerId, data) => apiRequest(`/isp/customers/${customerId}`, {
        method: 'PATCH',
        body: JSON.stringify(data)
    }),
    deleteCustomer: (customerId) => apiRequest(`/isp/customers/${customerId}`, {
        method: 'DELETE'
    }),
    acceptRenewal: (requestId) => apiRequest(`/isp/requests/${requestId}/accept-renewal`, {
        method: 'POST'
    }),
    acceptAddDays: (requestId) => apiRequest(`/isp/requests/${requestId}/accept-add-days`, {
        method: 'POST'
    }),
    acceptChangeBundle: (requestId) => apiRequest(`/isp/requests/${requestId}/accept-change-bundle`, {
        method: 'POST'
    }),
    denyRequest: (requestId, data = {}) => apiRequest(`/isp/requests/${requestId}/deny`, {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    getDashboardStats: () => apiRequest('/isp/dashboard/stats'),
    getIspNotifications: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/isp/notifications?${query}`);
    },
    markIspNotificationAsRead: (notificationId) => apiRequest(`/isp/notifications/${notificationId}/read`, {
        method: 'PATCH'
    }),
    deleteIspNotification: (notificationId) => apiRequest(`/isp/notifications/${notificationId}`, {
        method: 'DELETE'
    }),
    // ISP Tickets
    getIspTickets: (params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/isp/tickets?${query}`);
    },
    getIspTicket: (ticketId) => apiRequest(`/isp/tickets/${ticketId}`),
    updateTicketPriority: (ticketId, priority) => apiRequest(`/isp/tickets/${ticketId}/priority`, {
        method: 'PATCH',
        body: JSON.stringify({ priority })
    }),
    updateTicketStatus: (ticketId, status) => apiRequest(`/isp/tickets/${ticketId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
    }),
    addIspTicketMessage: (ticketId, message) => apiRequest(`/isp/tickets/${ticketId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message })
    }),
    bulkRenewCustomers: (customerIds) => apiRequest('/isp/customers/bulk-renew', {
        method: 'POST',
        body: JSON.stringify({ customerIds })
    }),
    bulkDeleteCustomers: (customerIds) => apiRequest('/isp/customers/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ customerIds })
    }),
    updateInvoiceStatus: (invoiceId, status) => apiRequest(`/isp/invoices/${invoiceId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
    }),
    createSubscription: (customerId, data) => apiRequest(`/isp/customers/${customerId}/subscriptions`, {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    endSubscription: (subscriptionId) => apiRequest(`/isp/subscriptions/${subscriptionId}/end`, {
        method: 'PATCH'
    }),
    addDaysToSubscription: (subscriptionId, days) => apiRequest(`/isp/subscriptions/${subscriptionId}/add-days`, {
        method: 'PATCH',
        body: JSON.stringify({ days })
    }),
    renewSubscription: (subscriptionId) => apiRequest(`/isp/subscriptions/${subscriptionId}/renew`, {
        method: 'POST'
    })
};


// Check if user is logged in
function checkAuth() {
    const user = getUser();
    if (!user) {
        window.location.href = '/';
        return;
    }
    return user;
}

// Login form handler
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const errorMessage = document.getElementById('error-message');
    
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            
            errorMessage.style.display = 'none';
            
            try {
                const response = await api.login(email, password);
                saveAuth(response.token, response.user);
                
                // Redirect based on role
                const roleRoutes = {
                    'ADMIN': '/admin.html',
                    'ISP_OWNER': '/isp.html',
                    'ISP_STAFF': '/isp.html',
                    'CUSTOMER': '/customer.html'
                };
                
                window.location.href = roleRoutes[response.user.role] || '/customer.html';
            } catch (error) {
                errorMessage.textContent = error.message || 'Login failed. Please check your credentials.';
                errorMessage.style.display = 'block';
            }
        });
    }
});

// Logout function
function logout() {
    api.logout().catch(() => {}); // Ignore errors
    clearAuth();
    window.location.href = '/';
}


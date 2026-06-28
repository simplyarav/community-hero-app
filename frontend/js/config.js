// Configuration variables
const CONFIG = {
    API_BASE_URL: window.location.origin + '/api'
};

// Initialize guest user ID if it doesn't exist
if (!localStorage.getItem('guest_user_id')) {
    const newId = 'guest_' + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('guest_user_id', newId);
}

const GUEST_USER_ID = localStorage.getItem('guest_user_id');

// Global authentication state
let authenticatedUser = null;

function isAuthenticated() {
    return authenticatedUser !== null;
}
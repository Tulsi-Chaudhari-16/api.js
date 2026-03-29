/**
 * This file handles all API calls from the frontend.
 * It also takes care of authentication and token handling.
 */

const API_BASE_URL = 'http://localhost:8080';

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Fetch access token from session storage
 */
function getAccessToken() {
    return sessionStorage.getItem('accessToken');
}

/**
 * Fetch refresh token from session storage
 */
function getRefreshToken() {
    return sessionStorage.getItem('refreshToken');
}

/**
 * Save tokens after login
 */
function storeTokens(accessToken, refreshToken) {
    sessionStorage.setItem('accessToken', accessToken);
    if (refreshToken) {
        sessionStorage.setItem('refreshToken', refreshToken);
    }
}

/**
 * Clears everything related to authentication
 */
function clearAuth() {
    sessionStorage.clear();
}

/**
 * Wrapper around fetch that automatically adds auth token
 * and retries once if token expires
 */
async function authenticatedFetch(url, options = {}) {
    const token = getAccessToken();
    
    if (!token) {
        throw new Error('No access token available');
    }

    // attach token to headers
    const headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`
    };

    let response = await fetch(url, { ...options, headers });

    // if token expired, try refreshing it
    if (response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
            headers.Authorization = `Bearer ${getAccessToken()}`;
            response = await fetch(url, { ...options, headers });
        } else {
            // if refresh fails, force login again
            clearAuth();
            window.location.href = 'login.html';
            throw new Error('Session expired. Please login again.');
        }
    }

    return response;
}

// ============================================
// AUTH APIs
// ============================================

/**
 * Register a new user (doctor)
 */
async function register(data) {
    const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Registration failed');
    }

    return result;
}

/**
 * Login user and store tokens
 */
async function login(credentials) {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials)
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Login failed');
    }

    // save tokens for future requests
    if (result.data) {
        storeTokens(result.data.accessToken, result.data.refreshToken);
        sessionStorage.setItem('sessionId', result.data.sessionId);
    }

    return result;
}

/**
 * Use refresh token to get a new access token
 */
async function refreshAccessToken() {
    const refreshToken = getRefreshToken();
    
    if (!refreshToken) {
        return false;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken })
        });

        const result = await response.json();
        
        if (response.ok && result.data) {
            sessionStorage.setItem('accessToken', result.data.accessToken);
            return true;
        }
        
        return false;
    } catch (error) {
        console.error('Token refresh failed:', error);
        return false;
    }
}

/**
 * Logout user and clear session
 */
async function logout() {
    try {
        await authenticatedFetch(`${API_BASE_URL}/api/auth/logout`, {
            method: 'POST'
        });
    } catch (error) {
        console.error('Logout error:', error);
    } finally {
        clearAuth();
        window.location.href = 'login.html';
    }
}

/**
 * Get currently logged-in user's info
 */
async function getCurrentUser() {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/auth/me`);
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to get user info');
    }

    if (result.data) {
        sessionStorage.setItem('user', JSON.stringify(result.data));
    }

    return result.data;
}

// ============================================
// PATIENT APIs
// ============================================

/**
 * Add a new patient
 */
async function createPatient(patientData) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/patients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientData })
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to create patient');
    }

    return result.data;
}

/**
 * Fetch patient details using ID
 */
async function getPatient(patientId) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/patients/${patientId}`);
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to get patient');
    }

    return result.data;
}

/**
 * Get list of patients (with pagination)
 */
async function listPatients(params = {}) {
    const queryParams = new URLSearchParams({
        page: params.page || 0,
        size: params.size || 20,
        sort: params.sort || 'createdAt',
        order: params.order || 'desc'
    });

    const response = await authenticatedFetch(`${API_BASE_URL}/api/patients?${queryParams}`);
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to list patients');
    }

    return result.data;
}

/**
 * Update existing patient details
 */
async function updatePatient(patientId, patientData) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/patients/${patientId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientData })
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to update patient');
    }

    return result.data;
}

/**
 * Remove a patient from system
 */
async function deletePatient(patientId) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/patients/${patientId}`, {
        method: 'DELETE'
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to delete patient');
    }

    return result;
}

// ============================================
// SCAN APIs
// ============================================

/**
 * Upload scan image for a patient
 */
async function uploadScan(file, patientId, metadata = '') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('patientId', patientId);
    if (metadata) {
        formData.append('metadata', metadata);
    }

    const response = await authenticatedFetch(`${API_BASE_URL}/api/scans/upload`, {
        method: 'POST',
        body: formData
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to upload scan');
    }

    return result.data;
}

/**
 * Get scan details
 */
async function getScan(scanId) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/scans/${scanId}`);
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to get scan');
    }

    return result.data;
}

/**
 * Download scan file
 */
async function downloadScan(scanId) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/scans/${scanId}/download`);
    
    if (!response.ok) {
        throw new Error('Failed to download scan');
    }

    return await response.blob();
}

/**
 * Returns URL for displaying scan in image tag
 */
function getScanDownloadUrl(scanId) {
    return `${API_BASE_URL}/api/scans/${scanId}/download`;
}

/**
 * Delete a scan
 */
async function deleteScan(scanId) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/scans/${scanId}`, {
        method: 'DELETE'
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to delete scan');
    }

    return result;
}

/**
 * Get all scans for a specific patient
 */
async function getPatientScans(patientId, params = {}) {
    const queryParams = new URLSearchParams({
        page: params.page || 0,
        size: params.size || 20
    });

    const response = await authenticatedFetch(
        `${API_BASE_URL}/api/patients/${patientId}/scans?${queryParams}`
    );
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to get patient scans');
    }

    return result.data;
}

// ============================================
// ML PREDICTION APIs
// ============================================

/**
 * Trigger prediction on a scan
 */
async function predictFromScan(scanId, options = {}) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/ml/predict/${scanId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options)
    });

    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Prediction failed');
    }

    return result.data;
}

/**
 * Fetch prediction result
 */
async function getPredictionResult(resultId) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/ml/results/${resultId}`);
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to get prediction result');
    }

    return result.data;
}

/**
 * Get all predictions for a patient
 */
async function getPatientPredictions(patientId, params = {}) {
    const queryParams = new URLSearchParams({
        page: params.page || 0,
        size: params.size || 20
    });

    const response = await authenticatedFetch(
        `${API_BASE_URL}/api/patients/${patientId}/predictions?${queryParams}`
    );
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error?.message || 'Failed to get predictions');
    }

    return result.data;
}

// ============================================
// EXPORT ALL FUNCTIONS
// ============================================

window.API = {
    register,
    login,
    logout,
    getCurrentUser,
    refreshAccessToken,
    
    createPatient,
    getPatient,
    listPatients,
    updatePatient,
    deletePatient,
    
    uploadScan,
    getScan,
    downloadScan,
    getScanDownloadUrl,
    deleteScan,
    getPatientScans,
    
    predictFromScan,
    getPredictionResult,
    getPatientPredictions,
    
    getAccessToken,
    clearAuth
};

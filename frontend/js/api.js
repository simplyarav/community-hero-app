/**
 * Submits a new issue to the backend.
 * @param {FormData} formData - The form data containing image, text, and location.
 * @returns {Promise<Object>} The created issue data.
 */
async function submitIssue(formData) {
    try {
        // Fetch automatically sets the correct headers for multipart/form-data
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues`, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to submit issue');
        }

        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}
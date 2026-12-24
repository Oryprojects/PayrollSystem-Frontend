import api from './api';

const settingsService = {
    /**
     * Get current company settings
     */
    getSettings: async () => {
        try {
            const response = await api.get('/settings');
            return response.data;
        } catch (error) {
            console.error('Error fetching settings:', error);
            throw error;
        }
    },

    /**
     * Update company settings
     */
    updateSettings: async (settings) => {
        try {
            const response = await api.put('/settings', settings);
            return response.data;
        } catch (error) {
            console.error('Error updating settings:', error);
            throw error;
        }
    }
};

export default settingsService;

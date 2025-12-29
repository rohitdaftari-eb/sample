// Bridge configuration for MAUI WebView
const MauiBridge = {
    /**
     * Add event to native calendar through MAUI bridge
     * @param {Object} eventData - Event details
     * @returns {Promise} - Promise resolving when event is added
     */
    addToCalendar: function(eventData) {
        return new Promise((resolve, reject) => {
            try {
                // Check if MAUI bridge is available
                if (window.chrome && window.chrome.webview) {
                    // For Windows MAUI WebView2
                    window.chrome.webview.postMessage(JSON.stringify({
                        action: 'addToCalendar',
                        data: eventData
                    }));
                    resolve({ success: true, message: 'Event sent to calendar' });
                } 
                else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mauiBridge) {
                    // For iOS MAUI WebView
                    window.webkit.messageHandlers.mauiBridge.postMessage(JSON.stringify({
                        action: 'addToCalendar',
                        data: eventData
                    }));
                    resolve({ success: true, message: 'Event sent to calendar' });
                }
                else if (window.NativeBridge && window.NativeBridge.addToCalendar) {
                    // Generic bridge method - this will be injected by MAUI
                    const result = window.NativeBridge.addToCalendar(JSON.stringify(eventData));
                    resolve({ success: true, message: result || 'Event added successfully' });
                }
                else {
                    // Fallback - use native web calendar API (create .ics file)
                    this.addToWebCalendar(eventData);
                    resolve({ success: true, message: 'Calendar event created' });
                }
            } catch (error) {
                reject({ success: false, message: error.message });
            }
        });
    },

    /**
     * Add event to native OS calendar using .ics file download
     * @param {Object} eventData - Event details
     */
    addToWebCalendar: function(eventData) {
        // Generate .ics file content
        const icsContent = this.generateICS(eventData);
        
        // Create blob and download
        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const url = window.URL.createObjectURL(blob);
        
        // Try to use Web Share API if available (better for mobile)
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [new File([blob], 'event.ics', { type: 'text/calendar' })] })) {
            const file = new File([blob], 'event.ics', { type: 'text/calendar' });
            navigator.share({
                files: [file],
                title: eventData.title,
                text: 'Add this event to your calendar'
            }).catch(err => {
                console.log('Share failed, falling back to download', err);
                this.downloadICS(url, eventData.title);
            });
        } else {
            // Fallback to direct download
            this.downloadICS(url, eventData.title);
        }
    },

    /**
     * Download .ics file
     * @param {string} url - Blob URL
     * @param {string} title - Event title for filename
     */
    downloadICS: function(url, title) {
        const link = document.createElement('a');
        link.href = url;
        link.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.ics`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
    },

    /**
     * Generate ICS (iCalendar) format content
     * @param {Object} eventData - Event details
     * @returns {string} - ICS format string
     */
    generateICS: function(eventData) {
        const formatDate = (dateString) => {
            const date = new Date(dateString);
            return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
        };

        const escapeICS = (str) => {
            return str.replace(/\\/g, '\\\\')
                      .replace(/;/g, '\\;')
                      .replace(/,/g, '\\,')
                      .replace(/\n/g, '\\n');
        };

        const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
        const uid = `${now}-${Math.random().toString(36).substr(2, 9)}@webcalendar`;

        let icsContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Web Calendar//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            `UID:${uid}`,
            `DTSTAMP:${now}`,
            `DTSTART:${formatDate(eventData.startDateTime)}`,
            `DTEND:${formatDate(eventData.endDateTime)}`,
            `SUMMARY:${escapeICS(eventData.title)}`,
        ];

        if (eventData.description) {
            icsContent.push(`DESCRIPTION:${escapeICS(eventData.description)}`);
        }

        if (eventData.location) {
            icsContent.push(`LOCATION:${escapeICS(eventData.location)}`);
        }

        icsContent.push(
            'STATUS:CONFIRMED',
            'SEQUENCE:0',
            'END:VEVENT',
            'END:VCALENDAR'
        );

        return icsContent.join('\r\n');
    },

    /**
     * Test if bridge is available
     * @returns {boolean}
     */
    isAvailable: function() {
        return !!(
            (window.chrome && window.chrome.webview) ||
            (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mauiBridge) ||
            (window.NativeBridge && window.NativeBridge.addToCalendar)
        );
    }
};

// Set default dates to today
window.addEventListener('DOMContentLoaded', function() {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentTime = now.toTimeString().slice(0, 5);
    
    document.getElementById('startDate').value = today;
    document.getElementById('startTime').value = currentTime;
    
    // Set end time to 1 hour later
    const endTime = new Date(now.getTime() + 60 * 60 * 1000);
    document.getElementById('endDate').value = today;
    document.getElementById('endTime').value = endTime.toTimeString().slice(0, 5);

    // Log bridge status
    console.log('MAUI Bridge available:', MauiBridge.isAvailable());
});

// Form submission handler
document.getElementById('calendarForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const statusMessage = document.getElementById('statusMessage');
    statusMessage.className = 'status-message';
    statusMessage.style.display = 'none';

    // Gather form data
    const formData = {
        title: document.getElementById('eventTitle').value.trim(),
        location: document.getElementById('eventLocation').value.trim(),
        startDate: document.getElementById('startDate').value,
        startTime: document.getElementById('startTime').value,
        endDate: document.getElementById('endDate').value,
        endTime: document.getElementById('endTime').value,
        description: document.getElementById('eventDescription').value.trim()
    };

    // Validate required fields
    if (!formData.title || !formData.startDate || !formData.startTime || !formData.endDate || !formData.endTime) {
        showStatus('Please fill in all required fields', 'error');
        return;
    }

    // Create ISO datetime strings
    const startDateTime = new Date(`${formData.startDate}T${formData.startTime}`);
    const endDateTime = new Date(`${formData.endDate}T${formData.endTime}`);

    // Validate dates
    if (endDateTime <= startDateTime) {
        showStatus('End time must be after start time', 'error');
        return;
    }

    // Prepare event data for native calendar
    const eventData = {
        title: formData.title,
        location: formData.location || '',
        description: formData.description || '',
        startDateTime: startDateTime.toISOString(),
        endDateTime: endDateTime.toISOString(),
        allDay: false
    };

    try {
        // Call the bridge to add event to native calendar
        const result = await MauiBridge.addToCalendar(eventData);
        
        if (result.success) {
            showStatus('✓ Event added to calendar successfully!', 'success');
            // Clear form after 2 seconds
            setTimeout(() => {
                clearForm();
            }, 2000);
        } else {
            showStatus('Failed to add event: ' + result.message, 'error');
        }
    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
        console.error('Calendar error:', error);
    }
});

/**
 * Show status message
 * @param {string} message - Message to display
 * @param {string} type - Message type (success/error)
 */
function showStatus(message, type) {
    const statusMessage = document.getElementById('statusMessage');
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    statusMessage.style.display = 'block';

    // Auto-hide after 5 seconds
    setTimeout(() => {
        statusMessage.style.display = 'none';
    }, 5000);
}

/**
 * Clear form and reset to defaults
 */
function clearForm() {
    document.getElementById('calendarForm').reset();
    
    // Reset dates to current date/time
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentTime = now.toTimeString().slice(0, 5);
    
    document.getElementById('startDate').value = today;
    document.getElementById('startTime').value = currentTime;
    
    const endTime = new Date(now.getTime() + 60 * 60 * 1000);
    document.getElementById('endDate').value = today;
    document.getElementById('endTime').value = endTime.toTimeString().slice(0, 5);

    // Hide status message
    document.getElementById('statusMessage').style.display = 'none';
}

// Sample events data
const sampleEvents = [
    {
        title: 'Team Standup',
        location: 'Zoom Room 1',
        description: 'Daily sync meeting to discuss progress and blockers',
        startDateTime: '2025-12-30T09:00:00',
        endDateTime: '2025-12-30T09:30:00'
    },
    {
        title: 'Project Review',
        location: 'Conference Room B',
        description: 'Q4 project presentation and stakeholder feedback session',
        startDateTime: '2026-01-02T14:00:00',
        endDateTime: '2026-01-02T15:30:00'
    },
    {
        title: 'Client Call',
        location: 'Microsoft Teams',
        description: 'Discussion on requirements and project timeline with client',
        startDateTime: '2026-01-03T10:00:00',
        endDateTime: '2026-01-03T11:00:00'
    },
    {
        title: 'Code Review Session',
        location: 'Development Lab',
        description: 'Review new features and discuss improvements',
        startDateTime: '2026-01-05T15:00:00',
        endDateTime: '2026-01-05T16:00:00'
    },
    {
        title: 'Team Lunch',
        location: 'The Italian Place',
        description: 'Monthly team building activity and casual networking',
        startDateTime: '2026-01-07T12:00:00',
        endDateTime: '2026-01-07T13:30:00'
    }
];

/**
 * Add sample event to calendar
 * @param {number} index - Index of the sample event
 */
async function addSampleEvent(index) {
    if (index < 0 || index >= sampleEvents.length) {
        console.error('Invalid event index');
        return;
    }

    const event = sampleEvents[index];
    
    try {
        // Prepare event data
        const eventData = {
            title: event.title,
            location: event.location,
            description: event.description,
            startDateTime: event.startDateTime,
            endDateTime: event.endDateTime,
            allDay: false
        };

        // Call the bridge to add event to native calendar
        const result = await MauiBridge.addToCalendar(eventData);
        
        if (result.success) {
            showStatus(`✓ "${event.title}" added to calendar!`, 'success');
        } else {
            showStatus('Failed to add event: ' + result.message, 'error');
        }
    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
        console.error('Calendar error:', error);
    }
}
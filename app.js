const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();

// Configuration
const DATA_FILE = path.join(__dirname, 'courses.json');
const PORT = 5000;

// Middleware to parse JSON request bodies
app.use(express.json());

// ------------------------------------------------------------
// Helper Functions
// ------------------------------------------------------------

// Load courses from the JSON file (create an empty file if it doesn't exist)
function loadCourses() {
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
        return [];
    }
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('Error loading courses:', error);
        return [];
    }
}

// Save the courses array back to the JSON file
function saveCourses(courses) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(courses, null, 2));
        return true;
    } catch (error) {
        console.error('Error saving courses:', error);
        return false;
    }
}

// Generate the next available course ID
function getNextId(courses) {
    if (courses.length === 0) return 1;
    return Math.max(...courses.map(c => c.id)) + 1;
}

// ------------------------------------------------------------
// API Endpoints
// ------------------------------------------------------------

// GET /api/courses – Retrieve all courses
app.get('/api/courses', (req, res) => {
    try {
        const courses = loadCourses();
        res.status(200).json({ success: true, count: courses.length, courses });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to retrieve courses' });
    }
});

// GET /api/courses/stats – Course statistics (must be BEFORE :id)
app.get('/api/courses/stats', (req, res) => {
    try {
        const courses = loadCourses();
        const total = courses.length;
        const byStatus = { 'Not Started': 0, 'In Progress': 0, 'Completed': 0 };
        courses.forEach(course => {
            if (byStatus.hasOwnProperty(course.status)) {
                byStatus[course.status]++;
            }
        });
        res.status(200).json({ success: true, total, byStatus });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to retrieve statistics' });
    }
});

// GET /api/courses/:id – Retrieve a single course by ID
app.get('/api/courses/:id', (req, res) => {
    try {
        const courseId = parseInt(req.params.id);
        const courses = loadCourses();
        const course = courses.find(c => c.id === courseId);
        if (course) {
            res.status(200).json({ success: true, course });
        } else {
            res.status(404).json({ success: false, error: `Course with ID ${courseId} not found` });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to retrieve course' });
    }
});

// POST /api/courses – Add a new course
app.post('/api/courses', (req, res) => {
    try {
        const data = req.body;
        if (!data || Object.keys(data).length === 0) {
            return res.status(400).json({ success: false, error: 'No data provided' });
        }

        // Validate required fields
        const requiredFields = ['name', 'description', 'target_date', 'status'];
        const missingFields = requiredFields.filter(field => !data[field]);
        if (missingFields.length > 0) {
            return res.status(400).json({
                success: false,
                error: `Missing required fields: ${missingFields.join(', ')}`
            });
        }

        // Validate status value
        const validStatuses = ['Not Started', 'In Progress', 'Completed'];
        if (!validStatuses.includes(data.status)) {
            return res.status(400).json({
                success: false,
                error: `Status must be one of: ${validStatuses.join(', ')}`
            });
        }

        const courses = loadCourses();
        const newCourse = {
            id: getNextId(courses),
            name: data.name,
            description: data.description,
            target_date: data.target_date,
            status: data.status,
            created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
        };

        courses.push(newCourse);
        if (saveCourses(courses)) {
            res.status(201).json({
                success: true,
                message: 'Course added successfully',
                course: newCourse
            });
        } else {
            res.status(500).json({ success: false, error: 'Failed to save course' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to add course' });
    }
});

// PUT /api/courses/:id – Update an existing course
app.put('/api/courses/:id', (req, res) => {
    try {
        const courseId = parseInt(req.params.id);
        const data = req.body;
        if (!data || Object.keys(data).length === 0) {
            return res.status(400).json({ success: false, error: 'No data provided' });
        }

        const courses = loadCourses();
        const courseIndex = courses.findIndex(c => c.id === courseId);
        if (courseIndex === -1) {
            return res.status(404).json({ success: false, error: `Course with ID ${courseId} not found` });
        }

        // Validate if status is being updated
        if (data.status) {
            const validStatuses = ['Not Started', 'In Progress', 'Completed'];
            if (!validStatuses.includes(data.status)) {
                return res.status(400).json({
                    success: false,
                    error: `Status must be one of: ${validStatuses.join(', ')}`
                });
            }
        }

        // Apply updates to course fields
        const course = courses[courseIndex];
        if (data.name) course.name = data.name;
        if (data.description) course.description = data.description;
        if (data.target_date) course.target_date = data.target_date;
        if (data.status) course.status = data.status;

        courses[courseIndex] = course;

        if (saveCourses(courses)) {
            res.status(200).json({ success: true, message: 'Course updated successfully', course });
        } else {
            res.status(500).json({ success: false, error: 'Failed to save changes' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to update course' });
    }
});

// DELETE /api/courses/:id – Delete a course
app.delete('/api/courses/:id', (req, res) => {
    try {
        const courseId = parseInt(req.params.id);
        const courses = loadCourses();
        const courseIndex = courses.findIndex(c => c.id === courseId);
        if (courseIndex === -1) {
            return res.status(404).json({ success: false, error: `Course with ID ${courseId} not found` });
        }

        const deletedCourse = courses.splice(courseIndex, 1)[0];
        if (saveCourses(courses)) {
            res.status(200).json({
                success: true,
                message: 'Course deleted successfully',
                deleted_course: deletedCourse
            });
        } else {
            res.status(500).json({ success: false, error: 'Failed to save changes' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to delete course' });
    }
});

// ------------------------------------------------------------
// Start the Server
// ------------------------------------------------------------
app.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('CodeCraftHub API is starting...');
    console.log('='.repeat(60));
    console.log(`Data will be stored in: ${path.resolve(DATA_FILE)}`);
    console.log(`API is available at: http://localhost:${PORT}`);
    console.log('='.repeat(60));
    console.log('\nPress CTRL+C to stop the server\n');
});
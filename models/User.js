
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    // User's basic details
    fullName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },

    password: {
        type: String,
        required: true
    },

    // Editable profile information
    phone: {
        type: String,
        default: '',
        trim: true
    },

    address: {
        type: String,
        default: '',
        trim: true
    },

    city: {
        type: String,
        default: '',
        trim: true
    },

    state: {
        type: String,
        default: '',
        trim: true
    },

    pincode: {
        type: String,
        default: '',
        trim: true
    },

    // Login tracking
    lastLoginAt: {
        type: Date,
        default: null
    },

    loginCount: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('User', userSchema);

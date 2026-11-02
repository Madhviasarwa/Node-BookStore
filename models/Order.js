
const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({

    // Unique order ID
    orderId: {
        type: String,
        required: true,
        unique: true
    },

    // Link order to registered user
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
        index: true
    },

    // Customer details
    customer: {
        fullName: {
            type: String,
            required: true
        },
        phone: {
            type: String,
            required: true
        },
        email: {
            type: String,
            default: ''
        },
        address: {
            type: String,
            required: true
        },
        city: {
            type: String,
            required: true
        },
        state: {
            type: String,
            required: true
        },
        pincode: {
            type: String,
            required: true
        }
    },

    // Purchased books
    items: [{
        bookId: String,
        title: String,
        price: Number,
        quantity: Number
    }],

    // Total order amount
    total: {
        type: Number,
        required: true
    },

    // Payment method
    paymentMethod: {
        type: String,
        enum: ['COD', 'ONLINE'],
        required: true
    },

    // Order status
    status: {
        type: String,
        default: 'Placed'
    },

    // Order date
    orderDate: {
        type: Date,
        default: Date.now
    }

}, {
    timestamps: true
});

// Create Order model
module.exports = mongoose.model('Order', orderSchema);

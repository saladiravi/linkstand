// const express = require("express");
// const path = require("path");
// const cors = require("cors");

 
// const adminRoutes = require('./routes/adminroutes');
// const userRoutes=require('./routes/userdataroutes');
  
// const app = express();

// app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); 
// app.use(express.json());
// app.use(cors()); 
 
// app.use('/admin', adminRoutes);
// app.use('/user',userRoutes);



// app.listen(5000, () => {
//     console.log("Server is running on port 5000");
// });


const express = require("express");
const path = require("path");
const cors = require("cors");

const adminRoutes = require('./routes/adminroutes');
const userRoutes = require('./routes/userdataroutes');

const app = express();

// CORS configuration
app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Disposition"]
}));

app.use(express.json());

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/admin', adminRoutes);
app.use('/user', userRoutes);

app.listen(5000, () => {
    console.log("Server is running on port 5000");
});
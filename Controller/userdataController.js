const pool = require('../db/db');
const QRCode = require('qrcode');
const { generateStyledQR } = require('../utils/styledQR');
 
 

exports.addUser = async (req, res) => {
  const {
    user_name,
    review,
    location,
    whatsapp,
    instagram,
    facebook,
    url,
    youtube,
    contact,
    city,
  } = req.body;

  const brochureFile = req.files?.brochure?.[0];
  const logoFile = req.files?.logo?.[0];

  const allowedMimeTypes = [
    'image/png',
    'image/jpg',
    'image/jpeg',
    'application/pdf'
  ];

  const isValidFile = (file) =>
    file && allowedMimeTypes.includes(file.mimetype);

  if (
    (brochureFile && !isValidFile(brochureFile)) ||
    (logoFile && !isValidFile(logoFile))
  ) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Invalid file type. Only PNG, JPG, JPEG, and PDF files are allowed.',
    });
  }

  if (!user_name || !city) {
    return res.status(400).json({
      statusCode: 400,
      message: 'Username and city are required.',
    });
  }

  const client = await pool.connect();

  try {
    const cityCodes = {
      vijayawada: 'VJ',
      hyderabad: 'HY',
    };

    const normalizedCity = city.trim().toLowerCase();

    const cityCode =
      cityCodes[normalizedCity] ||
      normalizedCity.substring(0, 2).toUpperCase();

    const currentDate = new Date();

    const expiryDate = new Date();
    expiryDate.setFullYear(expiryDate.getFullYear() + 1);

    await client.query('BEGIN');

    // Global lock: prevents duplicate serial numbers
    // across all cities during simultaneous registrations.
    await client.query(
      `SELECT pg_advisory_xact_lock(777123)`
    );

    // Get the highest existing serial number across all cities
    const sequenceResult = await client.query(
      `SELECT COALESCE(
        MAX(
          substring(user_qr_id FROM '^DIGILS-A([0-9]+)')::INTEGER
        ),
        0
      ) AS max_no
      FROM users
      WHERE user_qr_id ~ '^DIGILS-A[0-9]+[A-Z]+$'`
    );

    const nextNumber =
      Number(sequenceResult.rows[0].max_no) + 1;

    // Generate user QR ID
    const userQrId =
      `DIGILS-A${String(nextNumber).padStart(2, '0')}${cityCode}`;

    // Insert user
    const result = await client.query(
      `INSERT INTO users (
        user_name,
        review,
        location,
        whatsapp,
        instagram,
        facebook,
        url,
        brochure,
        youtube,
        logo,
        contact,
        date,
        expiry_date,
        genrateurl,
        city,
        user_qr_id
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, $15, $16
      )
      RETURNING *`,
      [
        user_name,
        review,
        location,
        whatsapp,
        instagram,
        facebook,
        url,
        brochureFile
          ? `uploads/${brochureFile.filename}`
          : null,
        youtube,
        logoFile
          ? `uploads/${logoFile.filename}`
          : null,
        contact,
        currentDate,
        expiryDate,
        '',
        city,
        userQrId
      ]
    );

    const newUser = result.rows[0];

    const userId = newUser.user_id;

    // Generate QR URL
    const qrData =
      `https://digispheretech.in/linkstand/${user_name}`;

    const qrCodePath =
      `uploads/qrcode_${userId}.png`;

    // Generate styled QR code
    await generateStyledQR(qrData, qrCodePath, {
      logoPath: logoFile
        ? `uploads/${logoFile.filename}`
        : null,
      color: '#057dcd',
      size: 1000,
    });

    // Update QR code details
    await client.query(
      `UPDATE users
       SET qr_code = $1,
           qr_scanner_image = $2,
           genrateurl = $3
       WHERE user_id = $4`,
      [
        qrCodePath,
        logoFile
          ? `uploads/${logoFile.filename}`
          : null,
        qrData,
        userId
      ]
    );

    await client.query('COMMIT');

    res.status(200).json({
      statusCode: 200,
      message: 'User added successfully with QR Code',
      user: {
        ...newUser,
        user_qr_id: userQrId,
        qr_code: qrCodePath,
        qr_scanner_image: logoFile
          ? `uploads/${logoFile.filename}`
          : null,
        genrateurl: qrData,
        date: currentDate,
        expiry_date: expiryDate
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');

    console.error('Error in addUser:', error);

    res.status(500).json({
      statusCode: 500,
      message: error.message || 'Error adding user'
    });

  } finally {
    client.release();
  }
};


exports.getAllUser = async (req, res) => {
  try {
    const alluser = await pool.query("SELECT * FROM users");
    res.status(200).json({
      statusCode: 200,
      message: 'Users Fetched Sucessfully',
      ads: alluser.rows,
    })
  } catch (err) {
    res.status(500).json({ message: 'Internal Server error' })
  }
}


exports.getUserbyId = async (req, res) => {
  try {
    const { user_id } = req.body

    const userid = await pool.query("SELECT * FROM users WHERE user_id=$1",
      [user_id]
    );
    if (userid.rows.length === 0) {
      return res.status(404).json({
        statusCode: 404,
        message: 'user not found'

      })
    }
    res.status(200).json({
      statusCode: 200,
      message: 'User Fetched Sucessfully',
      user: userid.rows
    })
  } catch (error) {
    res.status(500).json({ message: 'internal Server error' })
  }
}


 // Controller
exports.getUserProfile = async (req, res) => {
  const { user_name } = req.body;

  try {
    const userResult = await pool.query(
      `SELECT * FROM users WHERE user_name = $1`,
      [user_name]
    );

    if (userResult.rowCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = userResult.rows[0];
    const userId = user.user_id;

    const carouselResult = await pool.query(
      `SELECT * FROM tbl_carousel WHERE user_id = $1`,
      [userId]
    );

    res.status(200).json({
      user,
      carousel: carouselResult.rows
    });

  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
};


exports.deleteUser = async (req, res) => {
  try {
      const { user_id } = req.body;

      if (!user_id) {
          return res.status(400).json({
              statusCode: 400,
              message: 'user id is required',
          });
      }


      const checkUser = await pool.query(
          'SELECT * FROM users WHERE user_id = $1',
          [user_id]
      );

      if (checkUser.rows.length === 0) {
          return res.status(404).json({
              statusCode: 404,
              message: 'User not found',
          });
      }


      const deleteuser = await pool.query(
          'DELETE FROM users WHERE user_id = $1 RETURNING *',
          [user_id]
      );

      res.status(200).json({
          statusCode: 200,
          message: 'User deleted successfully',
          deleteduser: deleteuser.rows[0],
      });

  } catch (error) {

      res.status(500).json({
          statusCode: 500,
          message: 'Internal Server Error',
      });
  }
};


exports.updateUser = async (req, res) => {
  try {
    const {
      user_id, user_name, review, location, whatsapp,
      instagram, facebook, url, youtube, contact,city
    } = req.body;

    const brochureFile = req.files?.brochure?.[0];
    const logoFile = req.files?.logo?.[0];
    const allowedMimeTypes = ['image/png', 'image/jpg', 'image/jpeg', 'application/pdf'];

    const isValidFile = (file) => file && allowedMimeTypes.includes(file.mimetype);

    // Validate file types
    if ((brochureFile && !isValidFile(brochureFile)) || (logoFile && !isValidFile(logoFile))) {
      return res.status(400).json({
        statusCode: 400,
        message: 'Invalid file type. Only PNG, JPG, JPEG, and PDF files are allowed.',
      });
    }

    if (!user_id) {
      return res.status(400).json({
        statusCode: 400,
        message: 'User ID is required for updating',
      });
    }

    const fields = [];
    const values = [];
    let index = 1;
    let newGenrateUrl = null;

    if (brochureFile?.filename) {
      fields.push(`"brochure" = $${index++}`);
      values.push(`uploads/${brochureFile.filename}`);
    }

    if (logoFile?.filename) {
      fields.push(`"logo" = $${index++}`);
      values.push(`uploads/${logoFile.filename}`);
    }

    if (contact) {
      fields.push(`"contact" = $${index++}`);
      values.push(contact);
    }
    if (user_name) {
      fields.push(`"user_name" = $${index++}`);
      values.push(user_name);

      // Generate new URL if username changes
      newGenrateUrl = `https://digispheretech.in/linkstand/${user_name}`;
      fields.push(`"genrateurl" = $${index++}`);
      values.push(newGenrateUrl);
    }
    if (review) {
      fields.push(`"review" = $${index++}`);
      values.push(review);
    }
    if (location) {
      fields.push(`"location" = $${index++}`);
      values.push(location);
    }
    if (whatsapp) {
      fields.push(`"whatsapp" = $${index++}`);
      values.push(whatsapp);
    }
    if (instagram) {
      fields.push(`"instagram" = $${index++}`);
      values.push(instagram);
    }
    if (facebook) {
      fields.push(`"facebook" = $${index++}`);
      values.push(facebook);
    }
    if (url) {
      fields.push(`"url" = $${index++}`);
      values.push(url);
    }
    if (youtube) {
      fields.push(`"youtube" = $${index++}`);
      values.push(youtube);
    }
    if(city){
      fields.push(`"city"=$${index++}`);
      values.push()
    }
    if (fields.length === 0) {
      return res.status(400).json({
        statusCode: 400,
        message: 'No fields provided to update',
      });
    }

    values.push(user_id); // for WHERE clause

    const query = `
      UPDATE public.users
      SET ${fields.join(', ')}
      WHERE "user_id" = $${index}
      RETURNING *;
    `;

    const result = await pool.query(query, values);

    if (result.rowCount === 0) {
      return res.status(404).json({
        statusCode: 404,
        message: 'User not found',
      });
    }

    res.status(200).json({
      statusCode: 200,
      message: 'User updated successfully',
      user: result.rows[0],
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      statusCode: 500,
      message: 'Internal Server Error',
    });
  }
};

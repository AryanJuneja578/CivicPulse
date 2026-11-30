const User = require("../models/User");
const Department = require("../models/Department");
const Complaint = require("../models/Complaint");
const DuplicateReport = require("../models/DuplicateReport");

const getAllUsersForAdmin = async (req, res, next) => {
  try {
    const { role, search } = req.query;

    const query = {};

    if (role) query.role = role;

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { city: { $regex: search, $options: "i" } },
      ];
    }

    const users = await User.find(query)
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: users.length,
      users,
    });
  } catch (error) {
    next(error);
  }
};

const updateUserByAdmin = async (req, res, next) => {
  try {
    const {
      role,
      isActive,
      trustScore,
      name,
      phone,
      city,
      address,
      approvalStatus,
      isApproved,
    } = req.body;

    const user = await User.findById(req.params.id);

    if (!user) {
      res.status(404);
      throw new Error("User not found.");
    }

    const nextRole = role || user.role;
    const willDeactivate = isActive === false || isApproved === false || ["Rejected", "Pending"].includes(approvalStatus);

    if (nextRole && !["citizen", "department_officer", "admin"].includes(nextRole)) {
      res.status(400);
      throw new Error("Invalid user role.");
    }

    if (
      user._id.equals(req.user._id) &&
      (nextRole !== "admin" || willDeactivate)
    ) {
      res.status(400);
      throw new Error("You cannot demote or deactivate your own Admin account.");
    }

    if (
      user.role === "admin" &&
      (nextRole !== "admin" || willDeactivate)
    ) {
      const activeAdminCount = await User.countDocuments({
        role: "admin",
        isActive: true, isApproved: true, approvalStatus: "Approved",
      });

      if (activeAdminCount <= 1) {
        res.status(400);
        throw new Error("At least one active Admin account must remain.");
      }
    }

    if (role) {
      user.role = role;

      if (role !== "admin") {
        user.isApproved = true;
        user.approvalStatus = "Approved";
      }

      if (role === "admin" && !user.approvalStatus) {
        user.isApproved = false;
        user.approvalStatus = "Pending";
      }
    }

    if (isActive !== undefined) {
      user.isActive = isActive;
    }

    if (trustScore !== undefined && trustScore !== "") {
      user.trustScore = Number(trustScore);
    }

    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (city !== undefined) user.city = city;
    if (address !== undefined) user.address = address;

    // ✅ Admin approval logic
    if (req.body.departmentIds !== undefined) {
      const ids = req.body.departmentIds;
      if (user.role !== "department_officer" || !Array.isArray(ids) ||
          await Department.countDocuments({ _id: { $in: ids }, isActive: true }) !== ids.length) {
        res.status(400);
        throw new Error("Select valid active departments for this officer.");
      }
      user.departmentIds = ids;
    }
    if (approvalStatus) {
      user.approvalStatus = approvalStatus;

      if (approvalStatus === "Approved") {
        user.isApproved = true;
        user.approvedBy = req.user._id;
        user.approvedAt = new Date();
        if (isActive === undefined) user.isActive = true;
      }

      if (approvalStatus === "Rejected") {
        user.isApproved = false;
        user.isActive = false;
      }

      if (approvalStatus === "Pending") {
        user.isApproved = false;
      }
    }

    if (isApproved !== undefined) {
      user.isApproved = isApproved;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "User updated successfully.",
      user: user.getPublicProfile(),
    });
  } catch (error) {
    next(error);
  }
};

const getDepartmentManagement = async (req, res, next) => {
  try {
    const departments = await Department.find({}).sort({ name: 1 });

    return res.status(200).json({
      success: true,
      count: departments.length,
      departments,
    });
  } catch (error) {
    next(error);
  }
};

const createDepartmentByAdmin = async (req, res, next) => {
  try {
    const { name, category, officerName, email, phone, description } = req.body;

    if (!name || !category) {
      res.status(400);
      throw new Error("Department name and category are required.");
    }

    const exists = await Department.findOne({ name });

    if (exists) {
      res.status(400);
      throw new Error("Department already exists.");
    }

    const department = await Department.create({
      name,
      category,
      officerName,
      email,
      phone,
      description,
      activeComplaints: 0,
      resolvedComplaints: 0,
      isActive: true,
    });

    return res.status(201).json({
      success: true,
      message: "Department created successfully.",
      department,
    });
  } catch (error) {
    next(error);
  }
};

const updateDepartmentByAdmin = async (req, res, next) => {
  try {
    const department = await Department.findById(req.params.id);

    if (!department) {
      res.status(404);
      throw new Error("Department not found.");
    }

    const allowedFields = [
      "name",
      "category",
      "officerName",
      "email",
      "phone",
      "description",
      "isActive",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        department[field] = req.body[field];
      }
    });

    await department.save();

    return res.status(200).json({
      success: true,
      message: "Department updated successfully.",
      department,
    });
  } catch (error) {
    next(error);
  }
};

const getAdminStats = async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalAdmins,
      pendingAdmins,
      totalOfficers,
      totalCitizens,
      totalDepartments,
      totalComplaints,
      totalDuplicates,
      activeUsers,
      inactiveUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ role: "admin", approvalStatus: "Pending" }),
      User.countDocuments({ role: "department_officer" }),
      User.countDocuments({ role: "citizen" }),
      Department.countDocuments(),
      Complaint.countDocuments(),
      DuplicateReport.countDocuments(),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ isActive: false }),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalAdmins,
        pendingAdmins,
        totalOfficers,
        totalCitizens,
        totalDepartments,
        totalComplaints,
        totalDuplicates,
        activeUsers,
        inactiveUsers,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsersForAdmin,
  updateUserByAdmin,
  getDepartmentManagement,
  createDepartmentByAdmin,
  updateDepartmentByAdmin,
  getAdminStats,
};

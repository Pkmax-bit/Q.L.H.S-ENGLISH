const classesService = require('../services/classes.service');
const response = require('../utils/response');
const { emitNotification } = require('../socket');

const getAll = async (req, res, next) => {
  try {
    // Pass user info so service can filter by role
    const result = await classesService.getAll(req.query, req.user);
    return response.success(res, result.data, 'Classes retrieved', 200, result.pagination);
  } catch (error) {
    next(error);
  }
};

const getById = async (req, res, next) => {
  try {
    const cls = await classesService.getById(req.params.id, req.user);
    if (!cls) {
      return response.notFound(res, 'Class not found');
    }
    return response.success(res, cls, 'Class retrieved');
  } catch (error) {
    next(error);
  }
};

const getOverview = async (req, res, next) => {
  try {
    const result = await classesService.getOverview(req.params.id, req.user);
    if (!result) {
      return response.notFound(res, 'Class not found');
    }
    return response.success(res, result, 'Class overview retrieved');
  } catch (error) {
    next(error);
  }
};

const create = async (req, res, next) => {
  try {
    const cls = await classesService.create(req.body);
    emitNotification('class:created', cls);
    return response.created(res, cls, 'Class created successfully');
  } catch (error) {
    next(error);
  }
};

const update = async (req, res, next) => {
  try {
    const cls = await classesService.update(req.params.id, req.body);
    if (!cls) {
      return response.notFound(res, 'Class not found');
    }
    emitNotification('class:updated', cls);
    return response.success(res, cls, 'Class updated successfully');
  } catch (error) {
    next(error);
  }
};

const remove = async (req, res, next) => {
  try {
    const result = await classesService.remove(req.params.id);
    if (!result) {
      return response.notFound(res, 'Class not found');
    }
    emitNotification('class:deleted', { id: req.params.id });
    return response.success(res, null, 'Class deleted successfully');
  } catch (error) {
    next(error);
  }
};

const getStudents = async (req, res, next) => {
  try {
    const students = await classesService.getStudents(req.params.id);
    return response.success(res, students, 'Class students retrieved');
  } catch (error) {
    next(error);
  }
};

const addStudent = async (req, res, next) => {
  try {
    const { student_id, enrollment_date } = req.body;
    if (!student_id) {
      return response.badRequest(res, 'student_id is required');
    }
    const result = await classesService.addStudent(req.params.id, student_id, { enrollment_date });
    emitNotification('class:student_added', { class_id: req.params.id, student_id });
    return response.created(res, result, 'Student added to class');
  } catch (error) {
    if (error.statusCode) {
      return response.error(res, error.message, error.statusCode);
    }
    next(error);
  }
};

const addStudentsBatch = async (req, res, next) => {
  try {
    const { student_ids, enrollment_date } = req.body;
    if (!student_ids || !Array.isArray(student_ids) || student_ids.length === 0) {
      return response.badRequest(res, 'student_ids (array) is required');
    }
    const result = await classesService.addStudentsBatch(req.params.id, student_ids, { enrollment_date });
    emitNotification('class:students_added', { class_id: req.params.id, student_ids, ...result });
    return response.created(res, result, `Đã thêm ${result.added} học sinh vào lớp`);
  } catch (error) {
    if (error.statusCode) {
      return response.error(res, error.message, error.statusCode);
    }
    next(error);
  }
};

const createStudentAndEnroll = async (req, res, next) => {
  try {
    const { full_name, email, phone, password, enrollment_date } = req.body;
    const result = await classesService.createStudentAndEnroll(
      req.params.id,
      { full_name, email, phone, password },
      { enrollment_date },
    );
    emitNotification('class:student_added', {
      class_id: req.params.id,
      student_id: result.student.id,
    });
    return response.created(res, result, 'Đã tạo học sinh và ghi danh vào lớp');
  } catch (error) {
    if (error.statusCode) {
      return response.error(res, error.message, error.statusCode);
    }
    next(error);
  }
};

const removeStudentsBatch = async (req, res, next) => {
  try {
    const { student_ids } = req.body;
    if (!student_ids || !Array.isArray(student_ids) || student_ids.length === 0) {
      return response.badRequest(res, 'student_ids (array) is required');
    }
    const result = await classesService.removeStudentsBatch(req.params.id, student_ids);
    emitNotification('class:students_removed', { class_id: req.params.id, student_ids });
    return response.success(res, result, `Đã xóa ${result.removed} học sinh khỏi lớp`);
  } catch (error) {
    next(error);
  }
};

const removeStudent = async (req, res, next) => {
  try {
    const result = await classesService.removeStudent(req.params.id, req.params.studentId);
    if (!result) {
      return response.notFound(res, 'Student not found in class');
    }
    emitNotification('class:student_removed', { class_id: req.params.id, student_id: req.params.studentId });
    return response.success(res, null, 'Student removed from class');
  } catch (error) {
    next(error);
  }
};

const endClass = async (req, res, next) => {
  try {
    const cls = await classesService.endClass(req.params.id, req.user);
    if (!cls) {
      return response.notFound(res, 'Class not found');
    }
    emitNotification('class:updated', cls);
    return response.success(res, cls, 'Đã kết thúc lớp');
  } catch (error) {
    if (error.statusCode) {
      return response.error(res, error.message, error.statusCode);
    }
    next(error);
  }
};

module.exports = {
  getAll, getById, getOverview, create, update, remove,
  getStudents, addStudent, addStudentsBatch, createStudentAndEnroll, removeStudent, removeStudentsBatch,
  endClass,
};

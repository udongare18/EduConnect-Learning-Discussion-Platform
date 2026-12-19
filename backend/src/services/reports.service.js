import { reportsRepository } from '../repositories/reports.repository.js';
import { forbidden, unauthenticated } from '../utils/graphql-errors.js';

function assertAuthenticated(user) {
  if (!user) throw unauthenticated();
}

export const reportsService = {
  async studentDashboard(user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    return reportsRepository.studentDashboard(user.id);
  },

  async instructorDashboard(user) {
    assertAuthenticated(user);
    if (user.role !== 'instructor') throw forbidden();
    return reportsRepository.instructorDashboard(user.id);
  },

  async adminDashboard(user) {
    assertAuthenticated(user);
    if (user.role !== 'admin') throw forbidden();
    return reportsRepository.adminDashboard();
  },
};

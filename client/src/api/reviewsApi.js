import api from './axios';

export const reviewsApi = {
  queue: (params) => api.get('/reviews', { params }),
  eligibleReviewers: (proposalId) => api.get('/reviews/eligible-reviewers', { params: { proposal_id: proposalId } }),
  seatPanel: (proposalId, reviewerIds, dueDate) =>
    api.post(`/reviews/${proposalId}/assignments`, { reviewer_ids: reviewerIds, due_date: dueDate }),
  unseatReviewer: (assignmentId) => api.delete(`/reviews/assignments/${assignmentId}`),
  panel: (proposalId) => api.get(`/reviews/${proposalId}/panel`),

  myAssignments: (params) => api.get('/reviews/my-assignments', { params }),
  scoreSheet: (assignmentId) => api.get(`/reviews/assignments/${assignmentId}`),
  decline: (assignmentId, coiRemarks) => api.post(`/reviews/assignments/${assignmentId}/decline`, { coi_remarks: coiRemarks }),
  submitScoreSheet: (assignmentId, body) => api.post(`/reviews/assignments/${assignmentId}/submit`, body),

  decide: (proposalId, body) => api.post(`/reviews/${proposalId}/decision`, body),
  startReview: (proposalId) => api.patch(`/reviews/${proposalId}/mark`),
};

export default reviewsApi;

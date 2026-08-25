const ProgressService = require('../services/progressService');
const { handle } = require('../core/http/handlers');

const ProgressController = {
  list: handle(async (req, res) => {
    res.json(await ProgressService.list(req.user, req.query));
  }),

  add: handle(async (req, res) => {
    await ProgressService.add(req.body, req.user);
    res.status(201).json({ message: 'Progress update saved.' });
  }),
};

module.exports = ProgressController;

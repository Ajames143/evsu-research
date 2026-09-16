const PanelMemberService = require('../services/panelMemberService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const PanelMemberController = {
  roster: handle(async (req, res) => {
    res.json(await PanelMemberService.roster());
  }),

  replaceForUser: handle(async (req, res) => {
    const id = toId(req.params.userId, 'userId');
    const memberships = await PanelMemberService.replaceForUser(id, req.body);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = { memberships };
    res.json({ message: 'Panel membership updated.', memberships });
  }),
};

module.exports = PanelMemberController;

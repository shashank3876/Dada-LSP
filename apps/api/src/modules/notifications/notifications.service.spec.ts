import { NotificationsService } from './notifications.service';

describe('NotificationsService - Dual OTP (Gupshup WhatsApp + Resend Email)', () => {
  let service: NotificationsService;
  const originalFetch = global.fetch;

  beforeEach(() => {
    delete process.env.GUPSHUP_MODE;
    delete process.env.GUPSHUP_API_KEY;
    delete process.env.GUPSHUP_APP_NAME;
    delete process.env.GUPSHUP_SOURCE_NUMBER;
    delete process.env.GUPSHUP_OTP_TEMPLATE_ID;
    delete process.env.GUPSHUP_AUTO_OPT_IN;
    delete process.env.RESEND_API_KEY;
    service = new NotificationsService();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  describe('WhatsApp OTP (Gupshup)', () => {
    it('operates in simulation mode when GUPSHUP_API_KEY is not configured', async () => {
      const result = await service.sendWhatsappOtp('+919876543210', '482910', {
        organizationName: 'TechCorp Solutions',
        purpose: 'Corporate Portal Registration',
      });

      expect(result.success).toBe(true);
      expect(result.simulated).toBe(true);
      expect(result.channel).toBe('WHATSAPP_SIMULATED');
      expect(result.recipient).toBe('+919876543210');
      expect(result.messageId).toMatch(/^gupshup_sim_/);
    });

    it('formats 10-digit Indian mobile numbers with +91 prefix in simulation mode', async () => {
      const result = await service.sendPhoneOtp('9876543210', '123456');

      expect(result.success).toBe(true);
      expect(result.channel).toBe('WHATSAPP_SIMULATED');
      expect(result.recipient).toBe('+919876543210');
    });

    it('dispatches auto opt-in and template OTP via Gupshup Template API in live mode', async () => {
      process.env.GUPSHUP_MODE = 'live';
      process.env.GUPSHUP_API_KEY = 'gup_live_key_123';
      process.env.GUPSHUP_APP_NAME = 'MintBridgeApp';
      process.env.GUPSHUP_SOURCE_NUMBER = '917834811114';
      process.env.GUPSHUP_OTP_TEMPLATE_ID = 'tmpl-otp-001';

      global.fetch = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 202,
          text: jest.fn().mockResolvedValue('ok'),
        } as any)
        .mockResolvedValueOnce({
          ok: true,
          status: 202,
          json: jest.fn().mockResolvedValue({
            status: 'submitted',
            messageId: 'gupshup_msg_8923712',
          }),
        } as any);

      const result = await service.sendWhatsappOtp('9876543210', '654321', {
        organizationName: 'Acme Corp',
      });

      expect(result.success).toBe(true);
      expect(result.simulated).toBe(false);
      expect(result.channel).toBe('WHATSAPP');
      expect(result.messageId).toBe('gupshup_msg_8923712');

      expect(global.fetch).toHaveBeenNthCalledWith(
        1,
        'https://api.gupshup.io/sm/api/v1/app/opt/in/MintBridgeApp',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            apikey: 'gup_live_key_123',
            'Content-Type': 'application/x-www-form-urlencoded',
          }),
        }),
      );

      expect(global.fetch).toHaveBeenNthCalledWith(
        2,
        'https://api.gupshup.io/wa/api/v1/template/msg',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            apikey: 'gup_live_key_123',
            'Content-Type': 'application/x-www-form-urlencoded',
          }),
          body: expect.stringContaining('tmpl-otp-001'),
        }),
      );
    });

    it('falls back to Gupshup session text endpoint when GUPSHUP_OTP_TEMPLATE_ID is blank', async () => {
      process.env.GUPSHUP_MODE = 'live';
      process.env.GUPSHUP_API_KEY = 'gup_sandbox_key';
      process.env.GUPSHUP_APP_NAME = 'MintBridgeSandbox';
      process.env.GUPSHUP_SOURCE_NUMBER = '917834811114';
      process.env.GUPSHUP_AUTO_OPT_IN = 'false';

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 202,
        json: jest.fn().mockResolvedValue({
          status: 'submitted',
          messageId: 'gupshup_session_123',
        }),
      } as any);

      const result = await service.sendWhatsappOtp('9876543210', '778899', {
        organizationName: 'TechCorp',
        purpose: 'Registration',
      });

      expect(result.success).toBe(true);
      expect(result.channel).toBe('WHATSAPP');
      expect(result.messageId).toBe('gupshup_session_123');
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.gupshup.io/sm/api/v1/msg',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('778899'),
        }),
      );
    });

    it('returns failure cleanly when GUPSHUP_SOURCE_NUMBER is missing in live mode', async () => {
      process.env.GUPSHUP_MODE = 'live';
      process.env.GUPSHUP_API_KEY = 'gup_live_key_123';

      const result = await service.sendWhatsappOtp('9876543210', '654321');
      expect(result.success).toBe(false);
      expect(result.simulated).toBe(false);
      expect(result.channel).toBe('WHATSAPP');
      expect(result.error).toContain('GUPSHUP_SOURCE_NUMBER');
    });

    it('gracefully handles Gupshup upstream API error', async () => {
      process.env.GUPSHUP_MODE = 'live';
      process.env.GUPSHUP_API_KEY = 'bad_key';
      process.env.GUPSHUP_APP_NAME = 'MintBridgeApp';
      process.env.GUPSHUP_SOURCE_NUMBER = '917834811114';
      process.env.GUPSHUP_OTP_TEMPLATE_ID = 'tmpl-otp-001';
      process.env.GUPSHUP_AUTO_OPT_IN = 'false';

      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: jest.fn().mockResolvedValue({
          status: 'error',
          message: 'Portal user not found',
        }),
      } as any);

      const result = await service.sendWhatsappOtp('9876543210', '654321');

      expect(result.success).toBe(false);
      expect(result.simulated).toBe(false);
      expect(result.channel).toBe('WHATSAPP');
      expect(result.error).toContain('Portal user not found');
    });
  });

  describe('Email OTP (Resend)', () => {
    it('operates in simulation mode when RESEND_API_KEY is not configured', async () => {
      const result = await service.sendEmailOtp('shashank@yopmail.com', '482910', {
        recipientName: 'Shashank G',
        organizationName: 'TechCorp Solutions',
        purpose: 'Portal Access Verification',
      });

      expect(result.success).toBe(true);
      expect(result.simulated).toBe(true);
      expect(result.channel).toBe('EMAIL_SIMULATED');
      expect(result.recipient).toBe('shashank@yopmail.com');
      expect(result.messageId).toMatch(/^resend_sim_/);
    });

    it('dispatches to Resend Emails API when RESEND_API_KEY is present', async () => {
      process.env.RESEND_API_KEY = 're_test_key_123';
      const liveService = new NotificationsService();

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          id: 'resend_email_id_98234',
        }),
      } as any);

      const result = await liveService.sendEmailOtp('priya@techcorp.in', '772211', {
        recipientName: 'Priya Sharma',
      });

      expect(result.success).toBe(true);
      expect(result.simulated).toBe(false);
      expect(result.channel).toBe('EMAIL');
      expect(result.messageId).toBe('resend_email_id_98234');
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.resend.com/emails',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer re_test_key_123',
          }),
        }),
      );
    });

    it('gracefully handles Resend API failures', async () => {
      process.env.RESEND_API_KEY = 're_test_key_123';
      const liveService = new NotificationsService();

      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: jest.fn().mockResolvedValue({
          message: 'Domain not verified',
        }),
      } as any);

      const result = await liveService.sendEmailOtp('test@unverified.com', '123456');

      expect(result.success).toBe(false);
      expect(result.simulated).toBe(false);
      expect(result.error).toContain('Domain not verified');
    });
  });

  describe('Dual OTP Dispatch', () => {
    it('dispatches both WhatsApp and email OTP concurrently', async () => {
      const result = await service.sendDualOtp({
        mobile: '+919876543210',
        email: 'employee@techcorp.in',
        otp: '883311',
        organizationName: 'TechCorp Solutions',
        recipientName: 'Rajesh Kumar',
        purpose: 'Employee Registration',
      });

      expect(result.emailResult).toBeDefined();
      expect(result.emailResult.success).toBe(true);
      expect(result.emailResult.simulated).toBe(true);

      expect(result.whatsappResult).toBeDefined();
      expect(result.whatsappResult?.success).toBe(true);
      expect(result.whatsappResult?.channel).toBe('WHATSAPP_SIMULATED');
      expect(result.whatsappResult?.simulated).toBe(true);
    });

    it('handles dual OTP when mobile is not provided (email only)', async () => {
      const result = await service.sendDualOtp({
        email: 'employee@techcorp.in',
        otp: '883311',
        organizationName: 'TechCorp Solutions',
        recipientName: 'Rajesh Kumar',
      });

      expect(result.emailResult.success).toBe(true);
      expect(result.whatsappResult).toBeUndefined();
    });
  });

  describe('Loan Lifecycle Step Notifications (In-App + Email)', () => {
    it('persists in-app notification and dispatches simulated email for employee loan step', async () => {
      const mockPrisma: any = {
        employee: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'emp-1',
            firstName: 'Vikram',
            lastName: 'Joshi',
            officialEmail: 'vikram.j@techcorp.in',
            user: { id: 'user-1', email: 'vikram.j@techcorp.in', fullName: 'Vikram Joshi' },
            organization: { name: 'TechCorp Solutions' },
          }),
        },
        notification: {
          create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
          findMany: jest.fn().mockResolvedValue([{ id: 'notif-1', title: 'Loan Approved', isRead: false }]),
          count: jest.fn().mockResolvedValue(1),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };

      const notifService = new NotificationsService(mockPrisma);

      await notifService.notifyEmployeeLoanStep({
        employeeId: 'emp-1',
        title: 'InCred Loan Offer Approved!',
        message: 'Your offer of ₹1,00,000 is ready.',
        type: 'SUCCESS',
        linkUrl: '/employee/applications',
        applicationNumber: 'DADA-PL-123456',
        productType: 'PAYROLL_LOAN',
        stepLabel: 'Offer Approved',
        amountPaise: 10000000,
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          title: 'InCred Loan Offer Approved!',
          type: 'SUCCESS',
          linkUrl: '/employee/applications',
        }),
      });

      const list = await notifService.getForUser('user-1');
      expect(list.unreadCount).toBe(1);
      expect(list.notifications).toHaveLength(1);

      const marked = await notifService.markAsRead('user-1', 'notif-1');
      expect(marked.updated).toBe(1);

      const markedAll = await notifService.markAllAsRead('user-1');
      expect(markedAll.updated).toBe(1);
    });
  });
});

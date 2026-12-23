package auth

import (
	"context"
	"errors"
	"net/mail"
	"net/netip"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	SessionIdle     = 8 * time.Hour      // signed out after 8 hours without activity
	SessionAbsolute = 7 * 24 * time.Hour // and always after 7 days

	// Wrong passwords are counted per account and client network, so someone
	// guessing from elsewhere doesn't lock the owner out. The account-wide
	// limit slows guessing spread over many networks; reaching it takes at
	// least MaxAccountFailures/MaxFailedLogins of them.
	MaxFailedLogins    = 5
	MaxAccountFailures = 50
	LockoutDuration    = 15 * time.Minute
)

var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrLocked             = errors.New("account temporarily locked")
	ErrPending            = errors.New("account awaiting approval")
	ErrRejected           = errors.New("registration was not approved")
	ErrInactive           = errors.New("account is inactive")
)

// Directory tells registration which states and districts exist.
type Directory interface {
	HasState(state string) bool
	HasDistrict(state, district string) bool
}

type Service struct {
	Store Store
	Dir   Directory
	Now   func() time.Time
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

type Registration struct {
	Name       string `json:"name"`
	Email      string `json:"email"`
	Password   string `json:"password"`
	Mobile     string `json:"mobile"`
	Role       string `json:"role"`
	State      string `json:"state"`
	District   string `json:"district"`
	EmployeeID string `json:"employeeId"`
}

// ValidationError maps field name → user-facing message.
type ValidationError map[string]string

func (v ValidationError) Error() string { return "invalid registration" }

var (
	mobileRE   = regexp.MustCompile(`^[6-9][0-9]{9}$`)
	employeeRE = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9/-]{1,29}$`)
)

func textOK(s string, max int) bool {
	s = strings.TrimSpace(s)
	return s != "" && utf8.RuneCountInString(s) <= max && !strings.ContainsAny(s, "\x00<>")
}

// NormalizeMobile accepts "98450 10201", "+91 9845010201", "09845010201".
func NormalizeMobile(m string) string {
	m = strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, m)
	if len(m) == 12 && strings.HasPrefix(m, "91") {
		m = m[2:]
	} else if len(m) == 11 && strings.HasPrefix(m, "0") {
		m = m[1:]
	}
	return m
}

func (s *Service) validate(r *Registration) ValidationError {
	errs := ValidationError{}
	r.Name = strings.Join(strings.Fields(r.Name), " ")
	r.Email = strings.TrimSpace(r.Email)
	r.Mobile = NormalizeMobile(r.Mobile)
	r.EmployeeID = strings.TrimSpace(r.EmployeeID)
	r.District = strings.TrimSpace(r.District)

	if !textOK(r.Name, 100) {
		errs["name"] = "Enter your full name (up to 100 characters)"
	}
	if addr, err := mail.ParseAddress(r.Email); err != nil || addr.Address != r.Email || len(r.Email) > 254 || !strings.Contains(strings.SplitN(r.Email, "@", 2)[1], ".") {
		errs["email"] = "Enter a valid email address"
	}
	if msg := CheckPasswordPolicy(r.Password, r.Email); msg != "" {
		errs["password"] = "Password " + msg
	}
	if !mobileRE.MatchString(r.Mobile) {
		errs["mobile"] = "Enter a 10-digit Indian mobile number"
	}
	if !slices.Contains(Roles, r.Role) {
		errs["role"] = "Choose your role"
	}
	if !s.Dir.HasState(r.State) {
		errs["state"] = "Choose your state"
	} else if r.District != "" && !s.Dir.HasDistrict(r.State, r.District) {
		errs["district"] = "Choose a district in that state"
	}
	if !employeeRE.MatchString(r.EmployeeID) {
		errs["employeeId"] = "Enter your employee ID (letters, numbers, / or -)"
	}
	if len(errs) == 0 {
		return nil
	}
	return errs
}

// Register creates a pending account. A duplicate email is reported as
// success so the endpoint can't be used to discover who has an account.
func (s *Service) Register(ctx context.Context, r Registration) error {
	if errs := s.validate(&r); errs != nil {
		return errs
	}
	hash, err := HashPassword(r.Password)
	if err != nil {
		return err
	}
	_, err = s.Store.CreateUser(ctx, NewUser{
		Email: r.Email, Name: r.Name, Mobile: r.Mobile, Role: r.Role, State: r.State, District: r.District,
		EmployeeID: r.EmployeeID, PasswordHash: hash, Status: StatusPending,
	})
	if errors.Is(err, ErrEmailTaken) {
		return nil
	}
	return err
}

// clientNetwork is what login failures are counted against: the IPv4 address,
// or the /64 for IPv6, where one client usually controls the whole /64.
func clientNetwork(ip string) string {
	a, err := netip.ParseAddr(strings.TrimSpace(ip))
	if err != nil {
		return "unknown"
	}
	a = a.Unmap().WithZone("")
	if a.Is4() {
		return a.String()
	}
	return netip.PrefixFrom(a, 64).Masked().String()
}

type LoginResult struct {
	User      *User
	Token     string
	ExpiresAt time.Time
}

// Login checks credentials and opens a session. Account status is only
// revealed after the password has been verified. ErrLocked must not be shown
// to the client: only existing accounts lock, so it would reveal them.
func (s *Service) Login(ctx context.Context, email, password, userAgent, ip string) (*LoginResult, error) {
	now := s.now()
	if len(password) > MaxPasswordLen*4 {
		return nil, ErrInvalidCredentials
	}
	u, err := s.Store.UserByEmail(ctx, email)
	if errors.Is(err, ErrNotFound) {
		_, _ = VerifyPassword(password, dummyHash) // equalise timing
		return nil, ErrInvalidCredentials
	}
	if err != nil {
		return nil, err
	}
	network, since := clientNetwork(ip), now.Add(-LockoutDuration)
	fromNetwork, total, err := s.Store.LoginFailures(ctx, u.ID, network, since)
	if err != nil {
		return nil, err
	}
	if fromNetwork >= MaxFailedLogins || total >= MaxAccountFailures {
		_, _ = VerifyPassword(password, dummyHash) // equalise timing
		return nil, ErrLocked
	}
	ok, err := VerifyPassword(password, u.passwordHash)
	if err != nil {
		return nil, err
	}
	if !ok {
		if err := s.Store.RecordLoginFailure(ctx, u.ID, network, MaxFailedLogins, now, since); err != nil {
			return nil, err
		}
		return nil, ErrInvalidCredentials
	}
	switch u.Status {
	case StatusPending:
		return nil, ErrPending
	case StatusRejected:
		return nil, ErrRejected
	case StatusInactive:
		return nil, ErrInactive
	}
	if err := s.Store.RecordLoginSuccess(ctx, u.ID, network, now); err != nil {
		return nil, err
	}
	token, hash, err := NewSessionToken()
	if err != nil {
		return nil, err
	}
	exp := now.Add(SessionAbsolute)
	if len(userAgent) > 300 {
		userAgent = userAgent[:300]
	}
	if err := s.Store.CreateSession(ctx, Session{TokenHash: hash, UserID: u.ID, CreatedAt: now, ExpiresAt: exp, UserAgent: userAgent, IP: ip}); err != nil {
		return nil, err
	}
	t := now
	u.LastLoginAt = &t
	return &LoginResult{User: u, Token: token, ExpiresAt: exp}, nil
}

// Authenticate resolves a session token to an active user.
func (s *Service) Authenticate(ctx context.Context, token string) (*User, error) {
	if token == "" || len(token) > 100 {
		return nil, ErrNotFound
	}
	u, err := s.Store.SessionUser(ctx, HashToken(token), s.now(), SessionIdle)
	if err != nil {
		return nil, err
	}
	if u.Status != StatusActive {
		return nil, ErrNotFound
	}
	return u, nil
}

func (s *Service) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}
	return s.Store.DeleteSession(ctx, HashToken(token))
}

var ErrForbidden = errors.New("not allowed")

// Review lets a State Admin approve/reject/deactivate a user in their own
// state. Approving can also set the confirmed role.
func (s *Service) Review(ctx context.Context, admin *User, userID int64, status Status, role string) (*User, error) {
	if !admin.IsAdmin() {
		return nil, ErrForbidden
	}
	if status != StatusActive && status != StatusRejected && status != StatusInactive {
		return nil, ValidationError{"status": "must be active, rejected or inactive"}
	}
	if role != "" && !slices.Contains(Roles, role) {
		return nil, ValidationError{"role": "unknown role"}
	}
	target, err := s.Store.UserByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if target.State != admin.State {
		return nil, ErrNotFound // don't reveal users in other states
	}
	if target.ID == admin.ID {
		return nil, ValidationError{"status": "you can't change your own account"}
	}
	u, err := s.Store.ReviewUser(ctx, userID, status, role, admin.ID)
	if err != nil {
		return nil, err
	}
	if status != StatusActive {
		_ = s.Store.DeleteUserSessions(ctx, userID)
	}
	return u, nil
}

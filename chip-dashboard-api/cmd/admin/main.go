// Command admin manages dashboard accounts from the command line. It is how
// the first State Admin is created (nobody can self-register into an active
// admin account).
//
//	go run ./cmd/admin create-admin -email a@b.in -name "Full Name" -state rajasthan \
//	    -mobile 9876543210 -employee-id EMP-1
//
// The password is read from the terminal (or stdin), never from flags.
// DATABASE_URL comes from the environment or .env.local.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/config"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/db"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/fixtures"
	"golang.org/x/term"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	if len(os.Args) < 2 || os.Args[1] != "create-admin" {
		return errors.New("usage: admin create-admin -email … -name … -state … -mobile … -employee-id …")
	}
	fs := flag.NewFlagSet("create-admin", flag.ContinueOnError)
	email := fs.String("email", "", "email address")
	name := fs.String("name", "", "full name")
	state := fs.String("state", "", "state key, e.g. rajasthan")
	mobile := fs.String("mobile", "", "10-digit mobile")
	emp := fs.String("employee-id", "", "employee ID")
	if err := fs.Parse(os.Args[2:]); err != nil {
		return err
	}
	// Ask for anything not given as a flag (interactive use).
	in := bufio.NewReader(os.Stdin)
	ask := func(v *string, label string) error {
		if *v != "" || !term.IsTerminal(int(os.Stdin.Fd())) {
			return nil
		}
		fmt.Fprintf(os.Stderr, "%s: ", label)
		line, err := in.ReadString('\n')
		*v = strings.TrimSpace(line)
		return err
	}
	for _, q := range []struct {
		v     *string
		label string
	}{{email, "Email"}, {name, "Full name"}, {mobile, "Mobile (10 digits)"}, {emp, "Employee ID"}} {
		if err := ask(q.v, q.label); err != nil {
			return err
		}
	}
	if err := config.LoadDotEnv(".env.local"); err != nil {
		return err
	}
	data, err := fixtures.Load()
	if err != nil {
		return err
	}
	if _, ok := data.States[*state]; !ok {
		return fmt.Errorf("unknown state %q (use one of %s)", *state, strings.Join(data.StateList, ", "))
	}
	if *email == "" || *name == "" || *emp == "" {
		return errors.New("-email, -name and -employee-id are required")
	}
	m := auth.NormalizeMobile(*mobile)
	if len(m) != 10 {
		return errors.New("-mobile must be a 10-digit Indian mobile number")
	}

	pw, err := readPassword()
	if err != nil {
		return err
	}
	if msg := auth.CheckPasswordPolicy(pw, *email); msg != "" {
		return errors.New("password " + msg)
	}
	hash, err := auth.HashPassword(pw)
	if err != nil {
		return err
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("DATABASE_URL is not set")
	}
	pool, err := db.Open(context.Background(), url)
	if err != nil {
		return err
	}
	defer pool.Close()
	u, err := auth.NewPostgres(pool).CreateUser(context.Background(), auth.NewUser{
		Email: *email, Name: strings.TrimSpace(*name), Mobile: m, Role: auth.AdminRole, State: *state,
		EmployeeID: *emp, PasswordHash: hash, Status: auth.StatusActive,
	})
	if errors.Is(err, auth.ErrEmailTaken) {
		return errors.New("an account with that email already exists")
	}
	if err != nil {
		return err
	}
	fmt.Printf("Created active State Admin #%d <%s> for %s\n", u.ID, u.Email, *state)
	return nil
}

func readPassword() (string, error) {
	if term.IsTerminal(int(os.Stdin.Fd())) {
		fmt.Fprint(os.Stderr, "Password: ")
		a, err := term.ReadPassword(int(os.Stdin.Fd()))
		fmt.Fprintln(os.Stderr)
		if err != nil {
			return "", err
		}
		fmt.Fprint(os.Stderr, "Repeat password: ")
		b, err := term.ReadPassword(int(os.Stdin.Fd()))
		fmt.Fprintln(os.Stderr)
		if err != nil {
			return "", err
		}
		if string(a) != string(b) {
			return "", errors.New("passwords don't match")
		}
		return string(a), nil
	}
	line, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil && line == "" {
		return "", err
	}
	return strings.TrimRight(line, "\r\n"), nil
}

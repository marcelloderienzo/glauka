package main

import (
	"context"
	"errors"
	"net"
	"net/url"
	"strings"
	"time"
)

type activeAIRequest struct {
	cancel context.CancelFunc
}
type aiAudio struct{}

func developerEdition() bool { return false }

func (s *service) productStatus() map[string]any {
	return map[string]any{"plan": "open", "edition": "open-source"}
}

func verifyTarget(raw string) (*url.URL, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return nil, errors.New("Endpoint non valido")
	}
	name := strings.Trim(strings.ToLower(u.Hostname()), "[]")
	if u.Scheme != "https" && !(u.Scheme == "http" && (name == "localhost" || name == "127.0.0.1" || name == "::1")) {
		return nil, errors.New("HTTPS richiesto")
	}
	return u, nil
}

func validatedAIDial(ctx context.Context, network, address string, allowLocal bool) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, errors.New("Indirizzo endpoint non valido")
	}
	addrs, err := net.DefaultResolver.LookupIPAddr(ctx, host)
	if err != nil || len(addrs) == 0 {
		return nil, errors.New("Risoluzione DNS endpoint fallita")
	}
	for _, addr := range addrs {
		ip := addr.IP
		if ip.IsLoopback() {
			if !allowLocal {
				return nil, errors.New("Indirizzo loopback non consentito")
			}
			continue
		}
		if ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() {
			return nil, errors.New("Indirizzo di rete privata non consentito")
		}
	}
	return (&net.Dialer{Timeout: 10 * time.Second}).DialContext(ctx, network, net.JoinHostPort(addrs[0].IP.String(), port))
}

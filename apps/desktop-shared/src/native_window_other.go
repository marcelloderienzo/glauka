//go:build !windows

package main

import "errors"

func supportsNativeWindows() bool {
	return false
}

func runNativeDesktop(address, configDir string) error {
	return errors.New("Glauka uses its platform native launcher")
}

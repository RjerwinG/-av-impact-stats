import XCTest

final class AVImpactStatsUITests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    func testLogKillFromTapUpdatesCourt() throws {
        let app = launchFreshApp()
        let attack = app.buttons["Attack for Khloe Holeman"]
        XCTAssertTrue(attack.waitForExistence(timeout: 6))
        attack.tap()
        let kill = app.buttons["Kill"]
        XCTAssertTrue(kill.waitForExistence(timeout: 4))
        kill.tap()
        XCTAssertTrue(app.buttons["Undo (#3 Khloe Holeman Kill)"].waitForExistence(timeout: 4) || app.buttons["undoButton"].waitForExistence(timeout: 2))
    }

    func testAttackDropdownShowsCategoryStats() throws {
        let app = launchFreshApp()
        let attack = app.buttons["Attack for Mikaela Rae Garcia"]
        XCTAssertTrue(attack.waitForExistence(timeout: 6))
        attack.tap()
        XCTAssertTrue(app.buttons["Kill"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.buttons["In-Play"].waitForExistence(timeout: 2))
        XCTAssertTrue(app.buttons["Assist"].waitForExistence(timeout: 2))
        XCTAssertTrue(app.buttons["Error"].waitForExistence(timeout: 2))
        if app.buttons["Cancel"].exists {
            app.buttons["Cancel"].tap()
        } else {
            app.buttons["Kill"].tap()
        }
    }

    func testShorthandEntryLogsKillAndAssistCombo() throws {
        let app = launchFreshApp()
        let field = app.textFields["shorthandField"].exists ? app.textFields["shorthandField"] : app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 6))
        field.tap()
        field.typeText("3 K")
        app.buttons["Log"].tap()
        XCTAssertTrue(app.buttons["Undo (#3 Khloe Holeman Kill)"].waitForExistence(timeout: 4))

        field.tap()
        field.typeText("Bailey to Khloe K")
        app.buttons["Log"].tap()
        XCTAssertTrue(app.buttons["Undo (#3 Khloe Holeman Kill)"].waitForExistence(timeout: 4))
    }

    func testSubOutPopupSwapsBenchPlayer() throws {
        let app = launchFreshApp()
        let subOut = app.buttons["Sub Out"].firstMatch
        XCTAssertTrue(subOut.waitForExistence(timeout: 6))
        subOut.tap()
        XCTAssertTrue(app.staticTexts["Choose a sub"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.staticTexts["Sub out #1 Mikaela Rae Garcia. Pick who comes in."].exists)
        let subIn = app.buttons["subIn-p8"].exists ? app.buttons["subIn-p8"] : app.buttons["Sub In"].firstMatch
        subIn.tap()
        XCTAssertTrue(
            app.staticTexts["#8 Leila P."].waitForExistence(timeout: 4)
                || app.staticTexts["#8 Leila"].waitForExistence(timeout: 1)
                || app.staticTexts["#8 Leila Parkhurst"].waitForExistence(timeout: 1)
        )
        XCTAssertTrue(app.staticTexts["In Game (6/6)"].exists)
    }

    func testImpactSummaryShowsCalculatedStats() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-uiTesting", "-seedDemo", "-openImpact"]
        app.launch()

        XCTAssertTrue(app.navigationBars["Impact Stats"].waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["Kills & Hit %"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.staticTexts["Digs / Blocks"].exists)
        XCTAssertTrue(app.staticTexts["Pass Rating"].exists)
        XCTAssertTrue(app.staticTexts["Aces / Serve Err"].exists)
        XCTAssertTrue(app.staticTexts["Box Score — Set 1"].exists)
        XCTAssertTrue(app.staticTexts["Setter → Hitter — Set 1"].exists)
    }

    private func launchFreshApp() -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-uiTesting"]
        app.launch()
        XCTAssertTrue(app.staticTexts["In Game (6/6)"].waitForExistence(timeout: 6) || app.buttons["Log"].waitForExistence(timeout: 2))
        return app
    }
}

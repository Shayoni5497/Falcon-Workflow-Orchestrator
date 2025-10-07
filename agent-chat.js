class WorkflowOrchestratorAgent {
    constructor() {
        this.messagesContainer = null;
        this.inputElement = null;
        this.sendButton = null;
        this.isTyping = false;
        this.currentState = 'idle'; // idle, waiting_for_device, confirming_workflow
        this.selectedWorkflows = [];
        this.deviceName = '';
        this.currentWorkflowIndex = 0;
        
        // Available workflow types (grounding requirement)
        this.availableWorkflows = [
            { id: 'snmp', name: 'SNMP Test', description: 'Simple Network Management Protocol monitoring' },
            { id: 'ping', name: 'Ping Test', description: 'Network connectivity testing' },
            { id: 'lenel', name: 'Lenel Test', description: 'Access control system monitoring' },
            { id: 'reachability', name: 'Device Reachability Test', description: 'Device accessibility verification' }
        ];
        
        this.init();
    }

    init() {
        this.setupElements();
        this.setupEventListeners();
        this.displayWelcomeMessage();
    }

    setupElements() {
        this.messagesContainer = document.getElementById('messagesContainer');
        this.inputElement = document.getElementById('messageInput');
        this.sendButton = document.getElementById('sendButton');
        this.charCounter = document.querySelector('.char-counter');
    }

    setupEventListeners() {
        // Send button and enter key handling
        this.sendButton.addEventListener('click', () => this.handleSendMessage());
        this.inputElement.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.handleSendMessage();
            }
        });
        
        // Enable/disable send button and update character counter
        this.inputElement.addEventListener('input', () => {
            const hasText = this.inputElement.value.trim().length > 0;
            this.sendButton.disabled = !hasText;
            
            if (this.charCounter) {
                this.charCounter.textContent = `${this.inputElement.value.length}/2000`;
            }
        });

        // Quick action buttons
        document.querySelectorAll('.quick-action-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = e.currentTarget.dataset.action;
                this.handleQuickAction(action);
            });
        });

        // Header buttons
        document.getElementById('clearChatBtn')?.addEventListener('click', () => this.clearChat());
        document.getElementById('exportChatBtn')?.addEventListener('click', () => this.exportChat());
    }

    displayWelcomeMessage() {
        const welcomeMessage = {
            type: 'assistant',
            content: `👋 Welcome to the Workflow Orchestrator Agent! I'm here to help you build, discover, and manage your workflows.

**How can I assist you today?**

• **What workflows are there?** - Discover available workflow templates
• **Run or execute workflows** - Start predefined or custom workflows  
• **Build new workflows** - Create custom automation sequences
• **Get help with specific tasks** - Troubleshoot or optimize existing processes

Just type your question or request below, and I'll guide you through the process!`,
            timestamp: new Date()
        };
        
        this.displayMessage(welcomeMessage);
    }

    async handleSendMessage() {
        const message = this.inputElement.value.trim();
        if (!message || this.isTyping) return;

        // Display user message
        this.displayMessage({
            type: 'user',
            content: message,
            timestamp: new Date()
        });

        // Clear input
        this.inputElement.value = '';
        this.sendButton.disabled = true;
        if (this.charCounter) this.charCounter.textContent = '0/2000';

        // Show typing indicator and generate response
        this.showTypingIndicator();
        await this.generateResponse(message);
        this.hideTypingIndicator();
    }

    async generateResponse(userMessage) {
        const message = userMessage.toLowerCase().trim();
        
        // Handle different conversation states
        switch (this.currentState) {
            case 'waiting_for_device':
                this.handleDeviceInput(userMessage);
                break;
            case 'confirming_workflow':
                this.handleWorkflowConfirmation(userMessage);
                break;
            default:
                this.handleGeneralInput(message, userMessage);
                break;
        }
    }

    handleGeneralInput(message, originalMessage) {
        // Check for workflow discovery questions
        if (message.includes('what') && (message.includes('workflow') || message.includes('action')) && 
            (message.includes('there') || message.includes('available'))) {
            this.displayAvailableWorkflows();
        }
        // Check for workflow execution requests
        else if (message.includes('run') || message.includes('execute')) {
            this.displayWorkflowExecutionOptions();
        }
        // Handle general responses
        else {
            this.displayGeneralResponse(originalMessage);
        }
    }

    handleQuickAction(action) {
        switch (action) {
            case 'list-workflows':
                this.displayAvailableWorkflows();
                break;
            case 'run-workflows':
                this.displayWorkflowExecutionOptions();
                break;
            case 'device-status':
                this.displayMessage({
                    type: 'user',
                    content: 'Check device status',
                    timestamp: new Date()
                });
                this.showTypingIndicator();
                setTimeout(() => {
                    this.hideTypingIndicator();
                    this.displayGeneralResponse('Check device status');
                }, 1000);
                break;
        }
    }

    displayAvailableWorkflows() {
        // Grounding requirement: Use only the predefined workflows
        const workflowButtons = this.availableWorkflows.map(workflow => 
            `<button class="action-btn" onclick="workflowAgent.selectWorkflowForExecution('${workflow.id}')">${workflow.name}</button>`
        ).join('');

        const response = {
            type: 'assistant',
            content: `📋 **Available Tests and Actions:**

The available tests or actions are: **snmp test, ping test, lenel test, device reachability test**.

You can choose multiple tests such as snmp and ping together.

<div class="message-actions">
${workflowButtons}
</div>

Which test or action would you like to run?`,
            timestamp: new Date()
        };
        
        this.displayMessage(response);
    }

    displayWorkflowExecutionOptions() {
        const workflowButtons = this.availableWorkflows.map(workflow => 
            `<button class="action-btn" onclick="workflowAgent.selectWorkflowForExecution('${workflow.id}')">${workflow.name}</button>`
        ).join('');

        const response = {
            type: 'assistant',
            content: `🚀 **Which test or action would you like to run?**

You can select from these available tests: **snmp test, ping test, lenel test, device reachability test**.

<div class="message-actions">
${workflowButtons}
</div>

You can also run multiple tests in sequence (e.g., SNMP & Ping together).`,
            timestamp: new Date()
        };
        
        this.displayMessage(response);
    }

    selectWorkflowForExecution(workflowId) {
        const workflow = this.availableWorkflows.find(w => w.id === workflowId);
        if (!workflow) return;

        // Add to selected workflows if not already selected
        if (!this.selectedWorkflows.find(w => w.id === workflowId)) {
            this.selectedWorkflows.push(workflow);
        }

        // Update the UI to show selected workflow
        this.displayMessage({
            type: 'user',
            content: `Selected: ${workflow.name}`,
            timestamp: new Date()
        });

        this.showTypingIndicator();
        setTimeout(() => {
            this.hideTypingIndicator();
            
            // Ask for more selections or proceed to device input
            const otherWorkflows = this.availableWorkflows.filter(w => 
                !this.selectedWorkflows.find(selected => selected.id === w.id)
            );

            if (otherWorkflows.length > 0) {
                const additionalButtons = otherWorkflows.map(workflow => 
                    `<button class="action-btn" onclick="workflowAgent.selectWorkflowForExecution('${workflow.id}')">${workflow.name}</button>`
                ).join('');

                const proceedButton = '<button class="action-btn" onclick="workflowAgent.proceedToDeviceInput()" style="background: var(--azure-primary); color: white;">Proceed with Selected Tests</button>';

                this.displayMessage({
                    type: 'assistant',
                    content: `✅ **${workflow.name} selected!**

Selected workflows: ${this.selectedWorkflows.map(w => w.name).join(', ')}

Would you like to add more tests or proceed?

<div class="message-actions">
${additionalButtons}
${proceedButton}
</div>`,
                    timestamp: new Date()
                });
            } else {
                this.proceedToDeviceInput();
            }
        }, 500);
    }

    proceedToDeviceInput() {
        this.currentState = 'waiting_for_device';
        
        const selectedNames = this.selectedWorkflows.map(w => w.name).join(', ');
        
        this.displayMessage({
            type: 'assistant',
            content: `🔧 **Device Information Required**

Selected workflows: **${selectedNames}**

Please provide the device name or IP address to run these tests.

<div class="device-input-form">
<label for="deviceNameInput">Device Name / IP Address:</label>
<input type="text" id="deviceNameInput" placeholder="Enter device name or IP address" onkeypress="if(event.key==='Enter') workflowAgent.handleDeviceInputFromForm()">
<button class="action-btn" onclick="workflowAgent.handleDeviceInputFromForm()" style="background: var(--azure-primary); color: white; margin-top: 8px;">Continue</button>
</div>`,
            timestamp: new Date()
        });
    }

    handleDeviceInputFromForm() {
        const deviceInput = document.getElementById('deviceNameInput');
        if (deviceInput && deviceInput.value.trim()) {
            this.handleDeviceInput(deviceInput.value.trim());
        }
    }

    handleDeviceInput(deviceName) {
        this.deviceName = deviceName;
        this.currentState = 'confirming_workflow';
        this.currentWorkflowIndex = 0;

        this.displayMessage({
            type: 'user',
            content: deviceName,
            timestamp: new Date()
        });

        this.showTypingIndicator();
        setTimeout(() => {
            this.hideTypingIndicator();
            this.startWorkflowExecution();
        }, 1000);
    }

    async startWorkflowExecution() {
        // Execute workflows one by one with confirmation step
        for (let i = 0; i < this.selectedWorkflows.length; i++) {
            const workflow = this.selectedWorkflows[i];
            
            // Ask for workflow invocation confirmation
            await this.askWorkflowConfirmation(workflow);
            
            // Wait for user confirmation before proceeding
            await this.waitForConfirmation(workflow);
        }

        // All workflows completed
        await this.displayCompletionMessage();
    }

    async askWorkflowConfirmation(workflow) {
        const confirmButton = `<button class="action-btn" onclick="workflowAgent.confirmWorkflowExecution('${workflow.id}')" style="background: var(--azure-primary); color: white;">Yes, Execute ${workflow.name}</button>`;
        const skipButton = `<button class="action-btn" onclick="workflowAgent.skipWorkflow('${workflow.id}')">Skip This Test</button>`;

        this.displayMessage({
            type: 'assistant',
            content: `🔧 **Workflow Invocation Confirmation**

Device: **${this.deviceName}**
Test: **${workflow.name}**

Do you want to proceed with executing the ${workflow.name} for device "${this.deviceName}"?

<div class="message-actions">
${confirmButton}
${skipButton}
</div>`,
            timestamp: new Date()
        });
    }

    confirmWorkflowExecution(workflowId) {
        const workflow = this.availableWorkflows.find(w => w.id === workflowId);
        
        this.displayMessage({
            type: 'user',
            content: `Yes, execute ${workflow.name}`,
            timestamp: new Date()
        });

        this.executeWorkflowConfirmed(workflow);
    }

    skipWorkflow(workflowId) {
        const workflow = this.availableWorkflows.find(w => w.id === workflowId);
        
        this.displayMessage({
            type: 'user',
            content: `Skip ${workflow.name}`,
            timestamp: new Date()
        });

        this.showTypingIndicator();
        setTimeout(() => {
            this.hideTypingIndicator();
            this.displayMessage({
                type: 'assistant',
                content: `⏭️ **${workflow.name} Skipped**

Proceeding to next workflow in the sequence.`,
                timestamp: new Date()
            });
            
            // Continue to next workflow
            this.continueWorkflowSequence();
        }, 1000);
    }

    async executeWorkflowConfirmed(workflow) {
        this.showTypingIndicator();
        await this.delay(1500); // Simulate API call time
        this.hideTypingIndicator();

        let responseMessage = '';

        switch (workflow.id) {
            case 'snmp':
                responseMessage = `📊 **SNMP Test Execution**

SNMP API has been called for device: **${this.deviceName}**

✅ **SNMP is working as expected for this device**`;
                break;
            
            case 'ping':
                responseMessage = `🌐 **Ping Test Execution**

Ping test API called for device: **${this.deviceName}**

✅ **Ping test is working as expected**`;
                break;
            
            case 'lenel':
                responseMessage = `🔒 **Lenel Test Execution**

Lenel API has been called for device: **${this.deviceName}**

✅ **Lenel test is working as expected for this device**`;
                break;
            
            case 'reachability':
                responseMessage = `🔗 **Device Reachability Test Execution**

Device reachability API called for: **${this.deviceName}**

✅ **Device reachability test is working as expected**`;
                break;
        }

        this.displayMessage({
            type: 'assistant',
            content: responseMessage,
            timestamp: new Date()
        });

        // Continue to next workflow after a brief delay
        await this.delay(1500);
        this.continueWorkflowSequence();
    }

    continueWorkflowSequence() {
        this.currentWorkflowIndex++;
        
        if (this.currentWorkflowIndex < this.selectedWorkflows.length) {
            const nextWorkflow = this.selectedWorkflows[this.currentWorkflowIndex];
            this.askWorkflowConfirmation(nextWorkflow);
        } else {
            // All workflows completed
            this.displayCompletionMessage();
        }
    }

    async waitForConfirmation(workflow) {
        // This method sets up the workflow confirmation state
        // The actual confirmation happens through button clicks
        this.currentWorkflowIndex = this.selectedWorkflows.findIndex(w => w.id === workflow.id);
        return Promise.resolve();
    }

    async displayCompletionMessage() {
        this.showTypingIndicator();
        await this.delay(1000);
        this.hideTypingIndicator();

        const workflowNames = this.selectedWorkflows.map(w => w.name).join(', ');
        
        this.displayMessage({
            type: 'assistant',
            content: `🎉 **Workflow Execution Completed!**

✅ Successfully executed the following workflows:
${this.selectedWorkflows.map(w => `• ${w.name}`).join('\n')}

📧 **Email Notification**

<div class="email-notification">
<i class="fas fa-envelope"></i>
<div class="email-notification-content">
<h4>Execution Summary Sent</h4>
<p>A detailed report has been sent to your registered email address with the complete execution results.</p>
</div>
</div>

<div class="success-message">
<strong>All workflows have been successfully executed!</strong><br>
Device: ${this.deviceName}<br>
Completed: ${new Date().toLocaleString()}
</div>`,
            timestamp: new Date()
        });

        // Reset state for next execution
        this.resetState();
    }

    resetState() {
        this.currentState = 'idle';
        this.selectedWorkflows = [];
        this.deviceName = '';
        this.currentWorkflowIndex = 0;
    }

    displayGeneralResponse(userMessage) {
        const responses = [
            `I understand you're asking about "${userMessage}". Let me help you with workflow-related solutions!

For the best assistance, try asking:
• "What workflows are there?" - See available tests
• "Run or execute workflows" - Start workflow execution`,

            `Thanks for your question about "${userMessage}". As your Workflow Orchestrator Agent, I can help you:

• **Discover** available workflows (snmp test, ping test, lenel test, device reachability test)
• **Execute** workflows with your device parameters  

What specific workflow assistance do you need?`
        ];

        const randomResponse = responses[Math.floor(Math.random() * responses.length)];
        
        this.displayMessage({
            type: 'assistant',
            content: randomResponse,
            timestamp: new Date()
        });
    }

    displayMessage(message) {
        const messageElement = document.createElement('div');
        messageElement.className = `message ${message.type}`;
        
        const bubbleElement = document.createElement('div');
        bubbleElement.className = 'message-bubble';
        bubbleElement.innerHTML = this.formatMessage(message.content);
        
        const timeElement = document.createElement('div');
        timeElement.className = 'message-time';
        timeElement.textContent = message.timestamp.toLocaleTimeString();
        
        messageElement.appendChild(bubbleElement);
        messageElement.appendChild(timeElement);
        
        this.messagesContainer.appendChild(messageElement);
        this.scrollToBottom();
    }

    formatMessage(content) {
        // Convert markdown-style formatting to HTML
        return content
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/•/g, '<span class="bullet">•</span>')
            .replace(/\n/g, '<br>');
    }

    showTypingIndicator() {
        this.isTyping = true;
        const existingIndicator = document.getElementById('typingIndicator');
        if (existingIndicator) existingIndicator.remove();

        const typingElement = document.createElement('div');
        typingElement.className = 'typing-indicator';
        typingElement.id = 'typingIndicator';
        typingElement.innerHTML = `
            <div class="typing-dots">
                <span></span>
                <span></span>
                <span></span>
            </div>
        `;
        this.messagesContainer.appendChild(typingElement);
        this.scrollToBottom();
    }

    hideTypingIndicator() {
        this.isTyping = false;
        const typingElement = document.getElementById('typingIndicator');
        if (typingElement) {
            typingElement.remove();
        }
    }

    scrollToBottom() {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    clearChat() {
        this.messagesContainer.innerHTML = '';
        this.resetState();
        this.displayWelcomeMessage();
    }

    exportChat() {
        const messages = Array.from(this.messagesContainer.children)
            .filter(el => el.classList.contains('message'))
            .map(el => {
                const type = el.classList.contains('user') ? 'User' : 'Assistant';
                const content = el.querySelector('.message-bubble').textContent;
                const time = el.querySelector('.message-time').textContent;
                return `[${time}] ${type}: ${content}`;
            }).join('\n\n');

        const blob = new Blob([messages], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `workflow-chat-${new Date().toISOString().slice(0, 10)}.txt`;
        a.click();
        URL.revokeObjectURL(url);
    }
}

// Global instance for button callbacks
let workflowAgent;

// Initialize the agent when the page loads
document.addEventListener('DOMContentLoaded', () => {
    workflowAgent = new WorkflowOrchestratorAgent();
});